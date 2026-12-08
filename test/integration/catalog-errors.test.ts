// Catalog error kinds, cancellation and the answer's error field through the public client against the
// local mTLS server (Story 3 #1, #3, #5, FR-049, D-CATALOG-ERROR-FIELD). All values are synthetic.
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { KINDS, narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OPS = {
  'catalog.routeForOrganization': { path: '/rest/edi/v1/catalog/routeselector/companies', call: (c: StralforsClient, o?: { signal: AbortSignal }) => c.catalog.routeForOrganization({ code: '0007', organizationNumber: 'org-0000000001' }, o) },
  'catalog.routeForAddress': { path: '/rest/edi/v1/catalog/routeselector/addresses', call: (c: StralforsClient, o?: { signal: AbortSignal }) => c.catalog.routeForAddress({ code: '0007', address: 'example.com:0000' }, o) },
} as const;
const OP_NAMES = Object.keys(OPS) as (keyof typeof OPS)[];

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];
const client = () => {
  const c = createClient({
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
const composite = (message: string) => ({ compositeFault: { faults: [{ faultCode: 'EXAMPLE-0001', faultMessage: message }] }, message });

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
});

describe.each(OP_NAMES)('%s', (op) => {
  const { path, call } = OPS[op];

  it('Story 3 #5, FR-049: a 400 compositeFault with the ICD message is bad_request, status kept, fields [code]', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 400, composite('ICD code not valid')));
    const e = narrow(await rejection(call(client())), 'bad_request');
    expect(e.status).toBe(400);
    expect(e.fields).toEqual(['code']);
    expect(e.operation).toBe(op);
    expect(Object.values(e).map(String).join('|')).not.toContain('ICD code not valid');
  });

  it('Story 3 #5, FR-049: a 400 compositeFault with another message is bad_request with no fields, never validation_failed', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 400, composite('Invalid parameters')));
    const e = narrow(await rejection(call(client())), 'bad_request');
    expect(e.fields).toEqual([]);
  });

  it.each([
    ['upstream', 500, {}],
    ['upstream', 503, {}],
    ['forbidden', 403, {}],
    ['rate_limited', 429, { 'retry-after': '3' }],
  ] as const)('Story 3 #1, FR-049: %s for HTTP %i with the retryable flag of the kind', async (kind, status, headers) => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, status, { message: 'example' }, headers));
    const e = narrow(await rejection(call(client())), kind);
    expect(e.status).toBe(status);
    expect(e.retryable).toBe(KINDS[kind]);
    expect(server.apiRequests()).toHaveLength(1);
  });

  it('FR-049: a 429 keeps Retry-After as retryAfterMs', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 429, {}, { 'retry-after': '3' }));
    expect(narrow(await rejection(call(client())), 'rate_limited').retryAfterMs).toBe(3000);
  });

  it('Story 3 #1, FR-049: a 401 that stays a 401 after the one replay is auth, not retryable, status kept', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 401, {}));
    const e = narrow(await rejection(call(client())), 'auth');
    expect(e.status).toBe(401);
    expect(e.retryable).toBe(KINDS.auth);
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('FR-049: a connection reset after a successful exchange is upstream and retryable', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (q) => {
      q.socket.destroy();
    });
    const c = client();
    await c.scopes();
    const e = narrow(await rejection(call(c)), 'upstream');
    expect(e.retryable).toBe(KINDS.upstream);
  });

  it('Story 3 #3, FR-026: an AbortSignal aborted mid-call rejects with cancelled promptly', async () => {
    server = await startServer(pki);
    const arrived = new Promise<void>((r) => server.route(`GET ${path}`, () => r()));
    const ac = new AbortController();
    const settled = rejection(call(client(), { signal: ac.signal }));
    await arrived;
    const t0 = performance.now();
    ac.abort();
    const e = narrow(await settled, 'cancelled');
    expect(e.retryable).toBe(KINDS.cancelled);
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it('Story 3 #3, FR-026: an already aborted signal rejects with cancelled and sends nothing', async () => {
    server = await startServer(pki);
    const ac = new AbortController();
    ac.abort();
    narrow(await rejection(call(client(), { signal: ac.signal })), 'cancelled');
    expect(server.requests).toHaveLength(0);
  });

  it('FR-049, D-CATALOG-ERROR-FIELD: a non-null error field in a 200 answer is kept and does not throw', async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 200, { preferredRoute: null, routes: [], error: { note: 'example', code: 7 } }));
    await expect(call(client())).resolves.toMatchObject({ routes: [], error: { note: 'example', code: 7 } });
  });

  it('FR-049, D-CATALOG-ERROR-FIELD: a string error field next to found routes is kept too', async () => {
    server = await startServer(pki);
    const route = { directory: 'PEPPOL', address: 'example.com:0000' };
    server.route(`GET ${path}`, (_q, res) => json(res, 200, { preferredRoute: route, routes: [route], error: 'example note' }));
    await expect(call(client())).resolves.toMatchObject({ preferredRoute: route, error: 'example note' });
  });
});
