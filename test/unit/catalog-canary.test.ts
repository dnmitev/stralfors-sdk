// Identity canaries for both catalog operations (Story 3 #2, #4, FR-050, SC-014, constitution III).
// Planted values travel in the query and are echoed by the fake server; none may surface in an error or event.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, isStralforsError, type RequestEvent, type StralforsClient } from '../../src/index.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const PLANTED = {
  organizationNumber: 'CANARY-ORG-5560000000',
  address: 'canary-address.example.com:0099',
  sender: 'canary-sender-example',
  tenantId: randomUUID(),
};
// raw and URL-encoded forms: the query string carries the encoded form
const forms = Object.values(PLANTED).flatMap((v) => [v, encodeURIComponent(v), v.toUpperCase()]);
const ECHO = `Unknown company ${PLANTED.organizationNumber} at ${PLANTED.address} sender ${PLANTED.sender} tenant ${PLANTED.tenantId}`;

const OPS = {
  'catalog.routeForOrganization': {
    path: '/rest/edi/v1/catalog/routeselector/companies',
    call: (c: StralforsClient, code = '0007') => c.catalog.routeForOrganization({ code, organizationNumber: PLANTED.organizationNumber, sender: PLANTED.sender, tenantId: PLANTED.tenantId }),
  },
  'catalog.routeForAddress': {
    path: '/rest/edi/v1/catalog/routeselector/addresses',
    call: (c: StralforsClient, code = '0007') => c.catalog.routeForAddress({ code, address: PLANTED.address, sender: PLANTED.sender, tenantId: PLANTED.tenantId }),
  },
} as const;
type OpName = keyof typeof OPS;
const OP_NAMES = Object.keys(OPS) as OpName[];

const JSON_CT = { 'content-type': 'application/json' };
const echoBody = JSON.stringify({ message: ECHO, detail: ECHO });
type Reply = { status: number; headers: Record<string, string>; body: string };
const CASES: [string, Reply][] = [
  ['400 ICD', { status: 400, headers: JSON_CT, body: JSON.stringify({ compositeFault: { faults: [{ faultCode: 'EXAMPLE-0001', faultMessage: `ICD code not valid ${ECHO}` }] }, message: `ICD code not valid ${ECHO}` }) }],
  ['400 generic', { status: 400, headers: JSON_CT, body: JSON.stringify({ compositeFault: { faults: [{ faultCode: 'EXAMPLE-0002', faultMessage: ECHO, paramValues: [{ param: ECHO, value: ECHO }] }] }, message: ECHO }) }],
  ['400 problem details echoing a value in an errors key', { status: 400, headers: { 'content-type': 'application/problem+json' }, body: JSON.stringify({ title: ECHO, status: 400, errors: { [`${PLANTED.organizationNumber} ${PLANTED.address}`]: [ECHO], [PLANTED.sender]: [ECHO] } }) }],
  ['401', { status: 401, headers: JSON_CT, body: echoBody }],
  ['403', { status: 403, headers: JSON_CT, body: echoBody }],
  ['404 non-JSON', { status: 404, headers: { 'content-type': 'text/plain' }, body: ECHO }],
  ['429', { status: 429, headers: { ...JSON_CT, 'retry-after': '0' }, body: echoBody }],
  ['500', { status: 500, headers: JSON_CT, body: echoBody }],
  ['schema failure', { status: 200, headers: JSON_CT, body: JSON.stringify({ routes: ECHO, [PLANTED.organizationNumber]: ECHO }) }],
];

const renderings = (e: Error): Record<string, string> => ({
  message: e.message,
  stack: e.stack ?? '',
  string: String(e),
  spread: JSON.stringify({ ...e }) + inspect({ ...e }, { depth: 10 }),
  assign: JSON.stringify(Object.assign({}, e)) + inspect(Object.assign({}, e), { depth: 10 }),
  json: JSON.stringify(e),
  inspect: inspect(e, { depth: 10 }),
  inspectHidden: inspect(e, { depth: 10, showHidden: true }).replace(/\[stack\][^]*$/, ''),
});
/** `via: value` for each planted form found in any output channel. */
const leaks = (texts: Record<string, string>) =>
  Object.entries(texts).flatMap(([via, text]) => forms.filter((f) => text.includes(f)).map((f) => `${via}: ${f}`));

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];
const events: RequestEvent[] = [];
const client = () => {
  const c = createClient({
    environment: 'test',
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    onEvent: (e) => events.push(e),
    credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  events.length = 0;
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
  await server?.close();
});

const cross = OP_NAMES.flatMap((op) => CASES.map(([label, reply]) => [op, label, reply] as const));

describe('error renderings (Story 3 #2, FR-050, SC-014)', () => {
  it.each(cross)('Story 3 #2, SC-014: %s, %s shows no planted value in any rendering', async (op, _label, reply) => {
    server = await startServer(pki);
    server.route(`GET ${OPS[op].path}`, (_q, res) => {
      res.writeHead(reply.status, reply.headers);
      res.end(reply.body);
    });
    const e = await rejection(OPS[op].call(client()));
    expect(isStralforsError(e)).toBe(true);
    expect(leaks(renderings(e as Error))).toEqual([]);
  });

  it.each(OP_NAMES)('Story 3 #2, SC-014: %s with a connection reset shows no planted value in any rendering', async (op) => {
    server = await startServer(pki);
    server.route(`GET ${OPS[op].path}`, (q) => {
      q.socket.destroy();
    });
    const c = client();
    await c.scopes(); // a first successful exchange so the reset maps to upstream, not tls
    const e = await rejection(OPS[op].call(c));
    expect(isStralforsError(e)).toBe(true);
    expect(leaks(renderings(e as Error))).toEqual([]);
  });

  it.each(OP_NAMES)('Story 3 #2, SC-014: %s local request_invalid names the field but shows no planted value', async (op) => {
    server = await startServer(pki);
    const e = await rejection(OPS[op].call(client(), 'bad'));
    expect(isStralforsError(e) && e.kind).toBe('request_invalid');
    expect(leaks(renderings(e as Error))).toEqual([]);
  });
});

describe('per-call event (Story 3 #4, FR-050, SC-014)', () => {
  it.each(cross)('Story 3 #4, FR-050: %s, %s event has operation and status only, no path, query or value', async (op, _label, reply) => {
    server = await startServer(pki);
    server.route(`GET ${OPS[op].path}`, (_q, res) => {
      res.writeHead(reply.status, reply.headers);
      res.end(reply.body);
    });
    await rejection(OPS[op].call(client()));
    const ev = events.at(-1)!;
    expect(ev.operation).toBe(op);
    expect(ev.status).toBe(reply.status);
    expect(Object.keys(ev).filter((k) => !['operation', 'method', 'status', 'durationMs', 'errorKind', 'retried'].includes(k))).toEqual([]);
    const text = JSON.stringify(ev) + inspect(ev, { depth: 10 });
    expect(leaks({ event: text })).toEqual([]);
    expect(text).not.toContain('routeselector');
  });

  it.each(OP_NAMES)('Story 3 #4, FR-050: %s event of a successful call carries operation and status, no value', async (op) => {
    server = await startServer(pki);
    server.route(`GET ${OPS[op].path}`, (_q, res) => json(res, 200, { preferredRoute: null, routes: [], error: null }));
    await OPS[op].call(client());
    expect(events.at(-1)).toMatchObject({ operation: op, status: 200 });
    expect(leaks({ event: JSON.stringify(events.at(-1)) })).toEqual([]);
  });

  it.each(OP_NAMES)('Story 3 #4, FR-050: %s a locally rejected call emits no event carrying a value', async (op) => {
    server = await startServer(pki);
    await rejection(OPS[op].call(client(), 'bad'));
    expect(leaks({ events: JSON.stringify(events) })).toEqual([]);
  });
});

describe('canary sensitivity', () => {
  it('SC-014: the detector finds a planted value in the stack, the spread and the encoded query form', () => {
    const e = Object.assign(new Error('x'), { leak: encodeURIComponent(PLANTED.address) });
    expect(leaks(renderings(e)).length).toBeGreaterThan(0);
    expect(leaks({ a: `see ${PLANTED.tenantId}` }).length).toBeGreaterThan(0);
  });
});
