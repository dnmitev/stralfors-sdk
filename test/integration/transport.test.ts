// Request pipeline against the local mTLS server (research R1, R2, R4, R5).
import { randomInt, randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createTransport, type Transport } from '../../src/transport/request.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const API_INFO = '/rest/outputmanagement/apiomni/v2/apiinfo';
const VALIDATE = '/rest/outputmanagement/apiomni/v2/invoices/validate';
const SEND = '/rest/outputmanagement/apiomni/v2/invoices/false';
const apiInfo = { operation: 'omni.apiInfo', method: 'GET', path: API_INFO } as const;
const validate = { operation: 'omni.invoices.validate', method: 'PUT', path: VALIDATE, body: { document: {} } } as const;
const send = { operation: 'omni.invoices.send', method: 'POST', path: SEND, body: { document: {} } } as const;
const EVENT_KEYS = new Set(['operation', 'method', 'status', 'durationMs', 'errorKind', 'retried', 'attachments']);

let pki: Pki;
let server: TestServer;
const open: Transport[] = [];
const clientId = `client-${randomUUID()}`;
const clientSecret = `secret-${randomUUID()}`;

const transport = (o: { pair?: Pki['client']; url?: string; timeoutMs?: number; maxBodyBytes?: number; onEvent?: (e: unknown) => void } = {}) => {
  const pair = o.pair ?? pki.client;
  const t = createTransport({
    baseUrl: o.url ?? server.url,
    credentials: { clientId, clientSecret, cert: pair.cert, key: pair.key, passphrase: pair.passphrase },
    ca: pki.ca,
    timeoutMs: o.timeoutMs ?? 5_000,
    maxBodyBytes: o.maxBodyBytes ?? 4_194_304,
    ...(o.onEvent ? { onEvent: o.onEvent } : {}),
  });
  open.push(t);
  return t;
};
const bearer = (i: number) => server.apiRequests()[i]!.headers['authorization'];
const fail = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((t) => t.close()));
});

describe('request pipeline', () => {
  it('SC-006: 100 concurrent calls on a fresh transport cause exactly one token request', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { name: 'omni', status: 'active' }));
    const t = transport();
    await Promise.all(Array.from({ length: 100 }, () => t.request(apiInfo)));
    expect(server.tokenRequests()).toHaveLength(1);
    expect(server.apiRequests()).toHaveLength(100);
  });

  it('FR-002: API calls carry the bearer token', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    await transport().request(apiInfo);
    expect(bearer(0)).toBe(`Bearer ${server.issued[0]}`);
  });

  it('FR-002: GET 401 -> fresh token and one repeat', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`GET ${API_INFO}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, { name: 'omni' })));
    await expect(transport().request(apiInfo)).resolves.toEqual({ name: 'omni' });
    expect(server.tokenRequests()).toHaveLength(2);
    expect([bearer(0), bearer(1)]).toEqual([`Bearer ${server.issued[0]}`, `Bearer ${server.issued[1]}`]);
  });

  it('FR-002: validate 401 -> one repeat', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`PUT ${VALIDATE}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, { ok: true })));
    await expect(transport().request(validate)).resolves.toEqual({ ok: true });
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('FR-002: send 401 -> auth, never repeated', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND}`, (_q, res) => json(res, 401, {}));
    expect(await fail(transport().request(send))).toMatchObject({ kind: 'auth' });
    expect(server.apiRequests()).toHaveLength(1);
  });

  it('FR-002: 401 on the repeat -> auth after exactly one repeat', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 401, {}));
    expect(await fail(transport().request(apiInfo))).toMatchObject({ kind: 'auth' });
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('FR-002: a late 401 for an evicted token does not evict its replacement', async () => {
    server = await startServer(pki);
    const held: (() => void)[] = [];
    server.route(`GET ${API_INFO}`, (_q, res, entry) => {
      if (entry.headers['authorization'] !== `Bearer ${server.issued[0]}`) return json(res, 200, {});
      // answer both calls made with the first token only once both have arrived
      held.push(() => json(res, 401, {}));
      if (held.length === 2) for (const h of held) h();
    });
    const t = transport();
    await Promise.all([t.request(apiInfo), t.request(apiInfo)]);
    expect(server.tokenRequests()).toHaveLength(2);
  });

  it('FR-039: call exceeding CallOptions.timeoutMs -> timeout', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, () => {}); // never answers
    const e = narrow(await fail(transport().request(apiInfo, { timeoutMs: 150 })), 'timeout');
    expect(e.retryable).toBe(true);
  });

  it('FR-039: call exceeding ClientOptions.timeoutMs -> timeout', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, () => {});
    expect(await fail(transport({ timeoutMs: 150 }).request(apiInfo))).toMatchObject({ kind: 'timeout' });
  });

  it('FR-039: streamed body over maxBodyBytes -> too_large', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => {
      res.writeHead(200, { 'content-type': 'application/json' }); // chunked, no content-length
      res.write(`{"pad":"${'x'.repeat(4096)}`);
      res.end('"}');
    });
    expect(await fail(transport({ maxBodyBytes: 1024 }).request(apiInfo))).toMatchObject({ kind: 'too_large' });
  });

  it('FR-039: CallOptions.maxBodyBytes overrides the client limit', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { pad: 'x'.repeat(4096) }));
    expect(await fail(transport().request(apiInfo, { maxBodyBytes: 1024 }))).toMatchObject({ kind: 'too_large' });
  });

  it('D-TLS-RESET: foreign client certificate rejected before any success -> tls', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    expect(await fail(transport({ pair: pki.foreignClient }).request(apiInfo))).toMatchObject({ kind: 'tls' });
  });

  it('D-TLS-RESET: connection reset after a successful response -> upstream (retryable)', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    server.route('GET /rest/outputmanagement/apiomni/v2/invoices/channels', (q) => {
      q.socket.destroy();
    });
    const t = transport();
    await t.request(apiInfo);
    const e = narrow(
      await fail(t.request({ operation: 'omni.invoices.channels', method: 'GET', path: '/rest/outputmanagement/apiomni/v2/invoices/channels' })),
      'upstream',
    );
    expect(e.retryable).toBe(true);
  });

  it('D-TLS-RESET: untrusted server certificate -> tls', async () => {
    server = await startServer(pki, { serverCert: 'selfSigned' });
    expect(await fail(transport().request(apiInfo))).toMatchObject({ kind: 'tls' });
  });

  it('FR-027: onEvent receives operation, method, status, duration and retried', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    const events: Record<string, unknown>[] = [];
    await transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo);
    expect(events.at(-1)).toMatchObject({ operation: 'omni.apiInfo', method: 'GET', status: 200, retried: false });
    expect(typeof events.at(-1)!['durationMs']).toBe('number');
  });

  it('FR-027: onEvent marks a 401 replay as retried', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`GET ${API_INFO}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, {})));
    const events: Record<string, unknown>[] = [];
    await transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo);
    expect(events.at(-1)).toMatchObject({ operation: 'omni.apiInfo', status: 200, retried: true });
  });

  it('FR-027: onEvent of a failed call carries errorKind', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 503, {}));
    const events: Record<string, unknown>[] = [];
    await fail(transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo));
    expect(events.at(-1)).toMatchObject({ operation: 'omni.apiInfo', status: 503, errorKind: 'upstream' });
  });

  it('FR-027 SC-004: events carry only documented fields and no ids, headers, tokens or bodies', async () => {
    server = await startServer(pki);
    const correlationId = randomUUID();
    const candidate = `19${String(randomInt(1e9)).padStart(10, '0')}`;
    const guid = randomUUID().toUpperCase();
    const path = `/rest/outputmanagement/channellookup/v1/lookup/${correlationId}`;
    server.route(`GET ${path}`, (_q, res) => json(res, 200, { customerId: guid, results: [{ channel: 'Kivra', matchedCandidates: [candidate] }] }));
    server.route('POST /rest/outputmanagement/channellookup/v1/lookup', (_q, res) => json(res, 400, { message: `bad ${guid} ${candidate}` }));
    const events: Record<string, unknown>[] = [];
    const t = transport({ onEvent: (e) => events.push(e as Record<string, unknown>) });
    await t.request({ operation: 'lookup.read', method: 'GET', path });
    await fail(t.request({ operation: 'lookup.start', method: 'POST', path: '/rest/outputmanagement/channellookup/v1/lookup', body: { channels: ['Kivra'], candidates: [candidate] } }));
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) expect(Object.keys(e).filter((k) => !EVENT_KEYS.has(k))).toEqual([]);
    const text = JSON.stringify(events) + inspect(events, { depth: 10 });
    for (const v of [correlationId, candidate, guid, clientId, clientSecret, ...server.issued, 'Bearer', 'apiomni', 'channellookup']) expect(text).not.toContain(v);
  });

  it('FR-010 D-OMNI-DOUBLE-ENCODED: a JSON string body encoding an object is unwrapped', async () => {
    server = await startServer(pki);
    const result = { guid: randomUUID(), isTest: true };
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, JSON.stringify(JSON.stringify(result))));
    await expect(transport().request(validate)).resolves.toEqual(result);
  });

  it('FR-028: wrong-shape body on a read -> schema with paths only', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { info: { name: 42 } }));
    const schema = z.looseObject({ info: z.looseObject({ name: z.string() }) });
    const e = narrow(await fail(transport().request({ ...apiInfo, schema })), 'schema');
    expect(e.paths).toEqual(['info.name']);
  });

  it('FR-028 SC-004: schema error output contains no response value', async () => {
    server = await startServer(pki);
    const planted = randomUUID();
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { info: { name: [planted] } }));
    const schema = z.looseObject({ info: z.looseObject({ name: z.string() }) });
    const e = narrow(await fail(transport().request({ ...apiInfo, schema })), 'schema');
    expect(e.message + JSON.stringify(e) + inspect(e, { depth: 10 }) + JSON.stringify({ ...e })).not.toContain(planted);
  });

  it('FR-026: caller abort while the request is in flight -> cancelled', async () => {
    server = await startServer(pki);
    const ac = new AbortController();
    server.route(`GET ${API_INFO}`, () => ac.abort()); // aborts once the request arrived, never answers
    const e = narrow(await fail(transport().request(apiInfo, { signal: ac.signal })), 'cancelled');
    expect(e.retryable).toBe(false);
  });

  const circular: Record<string, unknown> = {};
  circular['self'] = circular;
  it.each([
    ['BigInt', { document: { amount: 1n } }],
    ['circular', { document: circular }],
  ])('FR-025: send body that cannot be serialised (%s) -> request_invalid, not_sent, nothing sent', async (_label, body) => {
    server = await startServer(pki);
    server.route(`POST ${SEND}`, (_q, res) => json(res, 200, {}));
    const e = narrow(await fail(transport().request({ ...send, body })), 'request_invalid');
    expect({ retryable: e.retryable, outcome: e.outcome }).toEqual({ retryable: false, outcome: 'not_sent' });
    expect(server.requests).toHaveLength(0);
  });
});

// Audit phase-05 finding: request.ts survivors (parseBody, call options, headers, events, replay table).
describe('request pipeline details', () => {
  const LOOKUP = '/rest/outputmanagement/channellookup/v1/lookup';
  const EXTENDED = '/rest/outputmanagement/channellookup/v1/lookup/extended';
  const cyclic: Record<string, unknown> = {};
  cyclic['self'] = cyclic;

  it.each([
    ['BigInt', { document: { amount: 1n } }],
    ['circular', { document: cyclic }],
  ])('FR-025: refusal of a body that cannot be serialised (%s) names no fields', async (_label, body) => {
    server = await startServer(pki);
    const e = narrow(await fail(transport().request({ ...send, body })), 'request_invalid');
    expect(e.fields).toEqual([]);
  });

  it.each([
    ['plain text', 'not json', 'not json'],
    ['a JSON string that is not JSON inside', JSON.stringify('hello'), 'hello'],
    ['a JSON string encoding a number', JSON.stringify('42'), '42'],
    ['a JSON string encoding null', JSON.stringify('null'), 'null'],
    ['a JSON number', '42', 42],
  ] as const)('FR-010 D-OMNI-DOUBLE-ENCODED: 2xx body of %s is returned as is', async (_label, text, expected) => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, text));
    await expect(transport().request(apiInfo)).resolves.toEqual(expected);
  });

  it('FR-010: an empty 2xx body resolves to undefined', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => { res.writeHead(204); res.end(); });
    await expect(transport().request(apiInfo)).resolves.toBeUndefined();
  });

  it('FR-010: status 299 is a success', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 299, { ok: true }));
    await expect(transport().request(apiInfo)).resolves.toEqual({ ok: true });
  });

  it.each(['timeoutMs', 'maxBodyBytes'] as const)('FR-039: invalid CallOptions.%s -> config naming it, nothing sent', async (field) => {
    server = await startServer(pki);
    const e = narrow(await fail(transport().request(apiInfo, { [field]: 0 })), 'config');
    expect(e.field).toBe(field);
    expect(server.requests).toHaveLength(0);
  });

  it('FR-039: token request exceeding the call timeout -> timeout, no API request', async () => {
    server = await startServer(pki, { token: () => {} }); // never answers
    expect(await fail(transport().request(apiInfo, { timeoutMs: 150 }))).toMatchObject({ kind: 'timeout', operation: 'omni.apiInfo' });
    expect(server.apiRequests()).toHaveLength(0);
  });

  it('FR-002: a body is sent as JSON with accept and content-type; a GET has no content-type', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, {}));
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    const t = transport();
    await t.request(validate);
    await t.request(apiInfo);
    const [put, get] = server.apiRequests();
    expect([put!.headers['accept'], put!.headers['content-type'], put!.body]).toEqual(['application/json', 'application/json', JSON.stringify(validate.body)]);
    expect([get!.headers['accept'], get!.headers['content-type']]).toEqual(['application/json', undefined]);
  });

  it('FR-002: a 401 that is not replayed drops the token, so the next call fetches a fresh one', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND}`, (_q, res) => json(res, 401, {}));
    const t = transport();
    await fail(t.request(send));
    await fail(t.request(send));
    expect(server.tokenRequests()).toHaveLength(2);
  });

  it.each([
    ['lookup.start', LOOKUP],
    ['lookup.startExtended', EXTENDED],
  ])('FR-002: %s 401 -> one repeat', async (operation, path) => {
    server = await startServer(pki);
    let n = 0;
    server.route(`POST ${path}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, { ok: true })));
    await expect(transport().request({ operation, method: 'POST', path, body: {} })).resolves.toEqual({ ok: true });
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('FR-007: 404 -> agreement_not_found carries the agreement id the call used', async () => {
    server = await startServer(pki);
    const actionId = randomUUID();
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 404, { message: 'Agreement not found' }));
    const e = narrow(await fail(transport().request({ ...validate, actionId })), 'agreement_not_found');
    expect(e.actionId).toBe(actionId);
  });

  it('FR-027: event of a call without a response has no status; a successful call has no errorKind', async () => {
    server = await startServer(pki, { serverCert: 'selfSigned' });
    const events: Record<string, unknown>[] = [];
    await fail(transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo));
    await server.close();
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    await transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo);
    expect(['status' in events[0]!, 'errorKind' in events[1]!]).toEqual([false, false]);
  });

  it('FR-027: durationMs is the elapsed time of the call', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, {}));
    const events: Record<string, unknown>[] = [];
    const started = performance.now();
    await transport({ onEvent: (e) => events.push(e as Record<string, unknown>) }).request(apiInfo);
    const elapsed = performance.now() - started;
    const d = events[0]!['durationMs'] as number;
    expect(d >= 0 && d <= elapsed).toBe(true);
  });
});
