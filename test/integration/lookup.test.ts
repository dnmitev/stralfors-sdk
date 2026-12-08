// Channel Lookup raw operations through the public client against the local mTLS server
// (Story 5 #1-#3, #5, #7, FR-017, FR-020; D-LOOKUP-PENDING-404, D-LOOKUP-EXTENDED-PENDING-400).
import { randomInt, randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, isStralforsError, type RequestEvent, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const LOOKUP = '/rest/outputmanagement/channellookup/v1';
const NOT_CONFIGURED = 'User configuration is missing for this channel.';

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = (onEvent?: (e: RequestEvent) => void) => {
  const c = createClient({
    ...(onEvent ? { onEvent } : {}),
    environment: 'test',
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);
const number = () => `19${String(randomInt(1e9)).padStart(10, '0')}`;

beforeAll(async () => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe('plain lookup (FR-017)', () => {
  it('Story 5 #1: start posts channels and candidates in the body and returns the correlation id', async () => {
    server = await startServer(pki);
    const correlationId = randomUUID();
    server.route(`POST ${LOOKUP}/lookup`, (_q, res) => json(res, 200, { correlationId }));
    const candidates = [number(), number()];
    await expect(client().lookup.start({ channels: ['Kivra', 'Billo'], candidates })).resolves.toEqual({ correlationId });
    const [sent] = server.apiRequests();
    expect(sent!.method).toBe('POST');
    expect(sent!.url).toBe(`${LOOKUP}/lookup`);
    expect(JSON.parse(sent!.body)).toEqual({ channels: ['Kivra', 'Billo'], candidates });
  });

  it('Story 5 #1, FR-017: a completed read returns state done with the typed results and unknown fields kept', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    const matched = number();
    const body = {
      customerId: 'customer-0001',
      results: [
        { channel: 'Kivra', matchedCandidates: [matched], error: '' },
        { channel: 'Billo', matchedCandidates: [], error: NOT_CONFIGURED, extra: 'kept' },
      ],
    };
    server.route(`GET ${LOOKUP}/lookup/${id}`, (_q, res) => json(res, 200, body));
    await expect(client().lookup.read(id)).resolves.toEqual({ state: 'done', ...body });
  });

  it('Story 5 #3, D-LOOKUP-PENDING-404: a 404 read -> { state: pending } without the server message', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/lookup/${id}`, (_q, res) => json(res, 404, { message: `Lookup with id ${id} not found` }));
    await expect(client().lookup.read(id)).resolves.toEqual({ state: 'pending' });
  });

  it('FR-017: a 500 read is an upstream error, not pending', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/lookup/${id}`, (_q, res) => json(res, 500, { message: 'internal' }));
    const e = narrow(await rejection(client().lookup.read(id)), 'upstream');
    expect(e.operation).toBe('lookup.read');
  });

  it.each([
    ['results not an array', { results: 'none' }],
    ['a result without a channel', { results: [{ matchedCandidates: [], error: '' }] }],
    ['matchedCandidates not an array', { results: [{ channel: 'Kivra', matchedCandidates: 'x', error: '' }] }],
  ])('FR-028: a malformed read answer (%s) -> schema', async (_label, body) => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/lookup/${id}`, (_q, res) => json(res, 200, body));
    const e = narrow(await rejection(client().lookup.read(id)), 'schema');
    expect(e.operation).toBe('lookup.read');
  });
});

const request = () => ({ candidates: [{ referenceId: 'ref-1', kivraRecipient: { ssn: number() } }, { referenceId: 'ref-2', einvoiceB2BRecipient: { lookupId: '0000000000', format: 'INVOICE', iso6523Code: '0007' } }] });

describe('extended lookup (FR-017)', () => {
  it('FR-017: startExtended posts the candidates in the body and returns the correlation id', async () => {
    server = await startServer(pki);
    const correlationId = randomUUID();
    server.route(`POST ${LOOKUP}/extendedlookup`, (_q, res) => json(res, 200, { correlationId }));
    const req = request();
    await expect(client().lookup.startExtended(req)).resolves.toEqual({ correlationId });
    const [sent] = server.apiRequests();
    expect(sent!.method).toBe('POST');
    expect(sent!.url).toBe(`${LOOKUP}/extendedlookup`);
    expect(JSON.parse(sent!.body)).toEqual(req);
  });

  it('FR-017: a completed extended read returns state done with candidates and channel errors', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    const body = {
      candidates: [{ referenceId: 'ref-1', availableInChannels: ['Kivra'], notAvailableInChannels: ['eInvoiceB2B'] }],
      channelErrors: [{ channel: 'Billo', error: NOT_CONFIGURED }],
    };
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => json(res, 200, body));
    await expect(client().lookup.readExtended(id)).resolves.toEqual({ state: 'done', ...body });
  });

  it.each([
    ['a JSON message', 'application/json', JSON.stringify({ message: 'invalid lookup' })],
    ['plain text', 'text/plain', 'invalid lookup'],
  ])('Story 5 #5, D-LOOKUP-EXTENDED-PENDING-400: 400 "invalid lookup" as %s -> { state: pending }', async (_label, type, text) => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => {
      res.writeHead(400, { 'content-type': type });
      res.end(text);
    });
    await expect(client().lookup.readExtended(id)).resolves.toEqual({ state: 'pending' });
  });

  it('D-LOOKUP-EXTENDED-PENDING-400: any other 400 on the extended read is an error, not pending', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) =>
      json(res, 400, { title: 'One or more validation errors occurred.', status: 400, traceId: '00-trace-01', errors: { '$.correlationId': ['bad'] } }, { 'content-type': 'application/problem+json' }));
    const e = await rejection(client().lookup.readExtended(id));
    expect(isStralforsError(e) && e.status).toBe(400);
    expect(isStralforsError(e) && e.operation).toBe('lookup.readExtended');
  });

  it('FR-017: a 404 on the extended read is an error, not pending', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => json(res, 404, { message: 'not found' }));
    const e = await rejection(client().lookup.readExtended(id));
    expect(isStralforsError(e) && e.status).toBe(404);
  });

  it.each([
    ['candidates not an array', { candidates: 'none', channelErrors: [] }],
    ['channelErrors missing', { candidates: [] }],
    ['a candidate without availableInChannels', { candidates: [{ referenceId: 'ref-1', notAvailableInChannels: [] }], channelErrors: [] }],
  ])('FR-028: a malformed extended read answer (%s) -> schema', async (_label, body) => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => json(res, 200, body));
    const e = narrow(await rejection(client().lookup.readExtended(id)), 'schema');
    expect(e.operation).toBe('lookup.readExtended');
  });

  it.each([
    ['start', 'lookup'],
    ['startExtended', 'extendedlookup'],
  ] as const)('FR-028: %s answer without a correlation id -> schema', async (op, segment) => {
    server = await startServer(pki);
    server.route(`POST ${LOOKUP}/${segment}`, (_q, res) => json(res, 200, { status: 'accepted' }));
    const c = client();
    const p = op === 'start' ? c.lookup.start({ channels: ['Kivra'], candidates: [number()] }) : c.lookup.startExtended(request());
    expect(narrow(await rejection(p), 'schema').operation).toBe(`lookup.${op}`);
  });
});

describe('401 replay (FR-002, contracts/public-api.md)', () => {
  it.each([
    ['start', 'lookup'],
    ['startExtended', 'extendedlookup'],
  ] as const)('FR-017: %s is repeated once with a fresh token after a 401', async (op, segment) => {
    server = await startServer(pki);
    const correlationId = randomUUID();
    let n = 0;
    server.route(`POST ${LOOKUP}/${segment}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, { correlationId })));
    const events: RequestEvent[] = [];
    const c = client((e) => events.push(e));
    const p = op === 'start' ? c.lookup.start({ channels: ['Kivra'], candidates: [number()] }) : c.lookup.startExtended(request());
    await expect(p).resolves.toEqual({ correlationId });
    expect(server.tokenRequests()).toHaveLength(2);
    const [first, second] = server.apiRequests();
    expect(server.apiRequests()).toHaveLength(2);
    expect(second!.body).toBe(first!.body);
    expect(events.at(-1)).toMatchObject({ operation: `lookup.${op}`, retried: true });
  });
});

describe('candidates travel only in request bodies (Story 5 #7, FR-020, SC-004)', () => {
  it('Story 5 #7: planted candidates and recipient data appear in bodies only, never in URLs, errors or events', async () => {
    server = await startServer(pki);
    const planted = [number(), number(), number(), `recipient-${randomUUID()}@example.com`];
    const [a, b, c, email] = planted as [string, string, string, string];
    const echo = `candidates ${planted.join(' ')}`;
    // Every lookup route answers with a body that echoes the planted values.
    server.route(`POST ${LOOKUP}/lookup`, (_q, res) => json(res, 500, { message: echo }));
    server.route(`POST ${LOOKUP}/extendedlookup`, (_q, res) => json(res, 400, { message: echo, errors: { [echo]: [echo] } }));
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/lookup/${id}`, (_q, res) => json(res, 404, { message: echo }));
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => json(res, 503, { message: echo }));

    const events: RequestEvent[] = [];
    const cl = client((e) => events.push(e));
    const errors = [
      await rejection(cl.lookup.start({ channels: ['Kivra'], candidates: [a, b] })),
      await rejection(cl.lookup.startExtended({ candidates: [{ referenceId: 'ref-1', kivraRecipient: { ssn: c }, einvoiceB2CRecipient: { ssn: c, emailAddress: email } }] })),
      await rejection(cl.lookup.readExtended(id)),
    ];
    await expect(cl.lookup.read(id)).resolves.toEqual({ state: 'pending' });

    const bodies = server.apiRequests().map((r) => r.body).join('\n');
    for (const v of planted) expect(bodies).toContain(v);
    const surfaces = [
      ...server.requests.map((r) => r.url),
      ...errors.map((e) => `${(e as Error).message} ${JSON.stringify(e)} ${JSON.stringify({ ...(e as object) })} ${inspect(e, { depth: 10 })}`),
      inspect(events, { depth: 10 }),
    ].join('\n');
    expect(planted.filter((v) => surfaces.includes(v))).toEqual([]);
    expect(events.map((e) => e.operation)).toEqual(['lookup.start', 'lookup.startExtended', 'lookup.readExtended', 'lookup.read']);
  });
});

const textRoute = (status: number, text: string) => (_q: unknown, res: ServerResponse) => {
  res.writeHead(status, { 'content-type': 'text/plain' });
  res.end(text);
};

describe('audit gaps (phase-07)', () => {
  it.each(['start', 'startExtended'] as const)('FR-020: %s binding errors keep top-level field names only, never candidate values', async (op) => {
    server = await startServer(pki);
    const planted = number();
    server.route(`POST ${LOOKUP}/${op === 'start' ? 'lookup' : 'extendedlookup'}`, (_q, res) =>
      json(res, 400, { title: 'One or more validation errors occurred.', status: 400, traceId: '00-trace-01', errors: { '$.candidates[0]': [`bad ${planted}`], channels: ['bad'], [planted]: [planted] } }, { 'content-type': 'application/problem+json' }));
    const c = client();
    const p = op === 'start' ? c.lookup.start({ channels: ['Kivra'], candidates: [planted] }) : c.lookup.startExtended({ candidates: [{ referenceId: 'ref-1', kivraRecipient: { ssn: planted } }] });
    const e = narrow(await rejection(p), 'bad_request');
    expect(e.fields).toEqual(['candidates', 'channels']);
    expect(`${e.message} ${JSON.stringify(e)} ${JSON.stringify({ ...e })} ${inspect(e, { depth: 10 })}`).not.toContain(planted);
  });

  it('D-LOOKUP-PENDING-404, D-ROUTE-404: a non-JSON 404 on the plain read -> route_not_found, not pending', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/lookup/${id}`, textRoute(404, 'no mapping rule matched'));
    expect(narrow(await rejection(client().lookup.read(id)), 'route_not_found').status).toBe(404);
  });

  it.each([
    ['plain text', 'text/plain', 'invalid lookup id'],
    ['a JSON message', 'application/json', JSON.stringify({ message: 'invalid lookup id' })],
  ])('D-LOOKUP-EXTENDED-PENDING-400: 400 "invalid lookup id" as %s -> an error with status 400, not pending', async (_label, type, text) => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, (_q, res) => {
      res.writeHead(400, { 'content-type': type });
      res.end(text);
    });
    const e = await rejection(client().lookup.readExtended(id));
    expect(isStralforsError(e) && e.status).toBe(400);
  });

  it('D-LOOKUP-EXTENDED-PENDING-400: a 500 with body "invalid lookup" -> upstream, not pending', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${LOOKUP}/extendedlookup/${id}`, textRoute(500, 'invalid lookup'));
    expect(narrow(await rejection(client().lookup.readExtended(id)), 'upstream').status).toBe(500);
  });

  it.each([
    ['read', 'lookup', 404, { message: '' }],
    ['readExtended', 'extendedlookup', 400, { message: 'invalid lookup' }],
  ] as const)('FR-027: a pending %s emits an event with status %s and no errorKind or candidate data', async (op, segment, status, body) => {
    server = await startServer(pki);
    const id = randomUUID();
    const planted = number();
    server.route(`GET ${LOOKUP}/${segment}/${id}`, (_q, res) => json(res, status, { ...body, detail: planted }));
    const events: RequestEvent[] = [];
    await expect(client((e) => events.push(e)).lookup[op](id)).resolves.toEqual({ state: 'pending' });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ operation: `lookup.${op}`, status });
    expect(events[0]).not.toHaveProperty('errorKind');
    expect(inspect(events, { depth: 10 })).not.toContain(planted);
  });

  it.each([
    ['start', 'lookup'],
    ['startExtended', 'extendedlookup'],
  ] as const)('D-LOOKUP-ID-FORMAT: a %s answer with a non-UUID correlation id -> schema', async (op, segment) => {
    server = await startServer(pki);
    server.route(`POST ${LOOKUP}/${segment}`, (_q, res) => json(res, 200, { correlationId: 'lookup-0001' }));
    const c = client();
    const p = op === 'start' ? c.lookup.start({ channels: ['Kivra'], candidates: [number()] }) : c.lookup.startExtended(request());
    expect(narrow(await rejection(p), 'schema').operation).toBe(`lookup.${op}`);
  });
});
