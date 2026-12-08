// Cancellation of every public operation against the local mTLS server
// (Story 7 #1-#3, FR-026, FR-009, SC-005). Stalled routes never answer; the abort must settle the call.
import { randomInt, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { performance } from 'node:perf_hooks';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type CallOptions, type StralforsClient } from '../../src/index.ts';
import { waitForLookup } from '../../src/helpers.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { fakeJwt, json, startServer, TOKEN_PATH, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const LOOKUP = '/rest/outputmanagement/channellookup/v1';
const TRACK = '/rest/outputmanagement/tracktrace/v1/document';
const BOUND_MS = 100; // SC-005
const ID = randomUUID();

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
const number = () => `19${String(randomInt(1e9)).padStart(10, '0')}`;

// Synthetic requests; placeholder values only.
const header = { timeStamp: '2026-01-01T00:00:00Z', sTT: { externalDocId: 'ext-0001' } };
const pdf = [{ attachment: { embeddedDocumentBinaryObject: { filename: 'a.pdf', mimeCode: 'application/pdf', value: Buffer.from(`%PDF-1.4 synthetic ${randomUUID()}`).toString('base64') } } }];
const invoice = () => ({ actionId: randomUUID(), consignmentId: `cons-${randomUUID().slice(0, 8)}`, document: { documentHeader: header, invoice: { invoiceTypeCode: '380', issueDate: '2026-01-01', additionalDocumentReference: pdf } } });
const letter = () => ({ actionId: randomUUID(), consignmentId: `cons-${randomUUID().slice(0, 8)}`, document: { documentHeader: header, letter: { additionalReference: pdf } } });

type Row = {
  /** route that stalls; the token route for operations whose only request is the token fetch */
  route: string;
  call: (c: StralforsClient, opts: CallOptions) => Promise<unknown>;
  /** send only: outcome when aborted before / after the body left */
  send?: true;
};
const ROWS: Record<string, Row> = {
  scopes: { route: `POST ${TOKEN_PATH}`, call: (c, o) => c.scopes(o) },
  'omni.apiInfo': { route: `GET ${OMNI}/apiinfo`, call: (c, o) => c.omni.apiInfo(o) },
  'omni.invoices.channels': { route: `GET ${OMNI}/invoices/channels`, call: (c, o) => c.omni.invoices.channels({}, o) },
  'omni.letters.channels': { route: `GET ${OMNI}/letters/channels`, call: (c, o) => c.omni.letters.channels({}, o) },
  'omni.invoices.templates': { route: `GET ${OMNI}/invoices/templates`, call: (c, o) => c.omni.invoices.templates(o) },
  'omni.letters.templates': { route: `GET ${OMNI}/letters/layouts`, call: (c, o) => c.omni.letters.templates(o) },
  'omni.invoices.example': { route: `GET ${OMNI}/invoices/document`, call: (c, o) => c.omni.invoices.example({ channels: 'Kivra' }, o) },
  'omni.letters.example': { route: `GET ${OMNI}/letters/document`, call: (c, o) => c.omni.letters.example({ channels: 'Kivra' }, o) },
  'omni.invoices.rules': { route: `GET ${OMNI}/invoices/rules`, call: (c, o) => c.omni.invoices.rules({ channel: 'Kivra' }, o) },
  'omni.letters.rules': { route: `GET ${OMNI}/letters/rules`, call: (c, o) => c.omni.letters.rules({ channel: 'Kivra' }, o) },
  'omni.invoices.validate': { route: `PUT ${OMNI}/invoices/validate`, call: (c, o) => c.omni.invoices.validate(invoice() as never, o) },
  'omni.letters.validate': { route: `PUT ${OMNI}/letters/validate`, call: (c, o) => c.omni.letters.validate(letter() as never, o) },
  'omni.invoices.send': { route: `POST ${OMNI}/invoices/false`, call: (c, o) => c.omni.invoices.send(invoice() as never, o), send: true },
  'omni.letters.send': { route: `POST ${OMNI}/letters/false`, call: (c, o) => c.omni.letters.send(letter() as never, o), send: true },
  'lookup.start': { route: `POST ${LOOKUP}/lookup`, call: (c, o) => c.lookup.start({ channels: ['Kivra'], candidates: [number()] }, o) },
  'lookup.read': { route: `GET ${LOOKUP}/lookup/${ID}`, call: (c, o) => c.lookup.read(ID, o) },
  'lookup.startExtended': { route: `POST ${LOOKUP}/extendedlookup`, call: (c, o) => c.lookup.startExtended({ candidates: [{ referenceId: 'ref-1', kivraRecipient: { ssn: number() } }] }, o) },
  'lookup.readExtended': { route: `GET ${LOOKUP}/extendedlookup/${ID}`, call: (c, o) => c.lookup.readExtended(ID, o) },
  'tracking.search': { route: `GET ${TRACK}/documents`, call: (c, o) => c.tracking.search({ documentId: ID }, o) },
  'tracking.history': { route: `GET ${TRACK}/${ID}/documentinfohistory`, call: (c, o) => c.tracking.history(ID, o) },
  'helpers.waitForLookup': { route: `GET ${LOOKUP}/lookup/${ID}`, call: (c, o) => waitForLookup((r) => c.lookup.read(ID, r), o.signal ? { signal: o.signal } : {}) },
};
const TABLE = Object.entries(ROWS);

/** Routes `key` to a handler that never answers; resolves with the request once its body arrived. */
const stall = (key: string) =>
  new Promise<IncomingMessage>((arrived) => server.route(key, (req) => arrived(req)));
/** Resolves true when the server sees the request's connection close within `ms`. */
const closedWithin = (req: IncomingMessage, ms: number) =>
  new Promise<boolean>((r) => {
    if (req.socket.destroyed) return r(true);
    const t = setTimeout(() => r(false), ms);
    req.socket.once('close', () => {
      clearTimeout(t);
      r(true);
    });
  });

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
});

describe('abort mid-flight (Story 7 #1, FR-026, SC-005)', () => {
  it.each(TABLE)(`SC-005, FR-026: %s aborted against a stalled server -> cancelled within ${BOUND_MS} ms`, async (_name, row) => {
    server = await startServer(pki);
    const arrived = stall(row.route);
    const ac = new AbortController();
    const settled = rejection(row.call(client(), { signal: ac.signal }));
    await arrived;
    const t0 = performance.now();
    ac.abort();
    narrow(await settled, 'cancelled');
    expect(performance.now() - t0).toBeLessThan(BOUND_MS);
  });

  it.each(TABLE.filter(([, r]) => !r.route.includes(TOKEN_PATH)))('Story 7 #1, FR-026: %s abort closes the underlying request', async (_name, row) => {
    server = await startServer(pki);
    const arrived = stall(row.route);
    const ac = new AbortController();
    const settled = rejection(row.call(client(), { signal: ac.signal }));
    const req = await arrived;
    ac.abort();
    await settled;
    expect(await closedWithin(req, 1_000)).toBe(true);
  });
});

describe('pre-aborted signal (FR-026)', () => {
  it.each(TABLE)('FR-026: %s with an already aborted signal -> cancelled, zero API and token requests', async (_name, row) => {
    server = await startServer(pki);
    server.route(row.route, (_q, res) => json(res, 500, {}));
    const ac = new AbortController();
    ac.abort();
    narrow(await rejection(row.call(client(), { signal: ac.signal })), 'cancelled');
    expect(server.apiRequests()).toHaveLength(0);
    expect(server.tokenRequests()).toHaveLength(0);
  });

  it.each(TABLE.filter(([, r]) => !r.send))('FR-009: %s cancelled error carries no send outcome', async (_name, row) => {
    server = await startServer(pki);
    const ac = new AbortController();
    ac.abort();
    const e = narrow(await rejection(row.call(client(), { signal: ac.signal })), 'cancelled') as { outcome?: unknown };
    expect(e.outcome).toBeUndefined();
  });
});

describe('send outcome on abort (Story 7 #3, FR-009)', () => {
  const SENDS = TABLE.filter(([, r]) => r.send);

  it.each(SENDS)('Story 7 #3: %s aborted after the body left -> cancelled, outcome unknown', async (_name, row) => {
    server = await startServer(pki);
    const arrived = stall(row.route);
    const ac = new AbortController();
    const settled = rejection(row.call(client(), { signal: ac.signal }));
    await arrived;
    ac.abort();
    expect(narrow(await settled, 'cancelled').outcome).toBe('unknown');
  });

  it.each(SENDS)('FR-009: %s aborted before the call -> cancelled, outcome not_sent', async (_name, row) => {
    server = await startServer(pki);
    const ac = new AbortController();
    ac.abort();
    expect(narrow(await rejection(row.call(client(), { signal: ac.signal })), 'cancelled').outcome).toBe('not_sent');
  });

  it.each(SENDS)('FR-009, Story 3 #5: %s with a cached token and an already aborted signal -> cancelled, not_sent, nothing sent', async (_name, row) => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/apiinfo`, (_q, res) => json(res, 200, { status: 'active' }));
    const c = client();
    await c.omni.apiInfo(); // warm-up: the token is now cached
    const before = server.apiRequests().length;
    const ac = new AbortController();
    ac.abort();
    expect(narrow(await rejection(row.call(c, { signal: ac.signal })), 'cancelled').outcome).toBe('not_sent');
    expect(server.apiRequests()).toHaveLength(before);
  });

  it.each(SENDS)('FR-026: %s with a cached token and an already aborted signal -> cancelled error names the send operation', async (name, row) => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/apiinfo`, (_q, res) => json(res, 200, { status: 'active' }));
    const c = client();
    await c.omni.apiInfo(); // warm-up: the token is now cached
    const ac = new AbortController();
    ac.abort();
    expect(narrow(await rejection(row.call(c, { signal: ac.signal })), 'cancelled').operation).toBe(name);
  });
});

describe('shared token fetch (Story 7 #2, FR-026)', () => {
  it('Story 7 #2: one of two callers waiting on the token aborts -> it rejects cancelled, the other still gets the token', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let tokenArrived!: () => void;
    const tokenSeen = new Promise<void>((r) => (tokenArrived = r));
    server = await startServer(pki, {
      token: async (_q, res) => {
        tokenArrived();
        await gate;
        json(res, 200, { access_token: fakeJwt({ scope: 'apiomni.read', exp: Math.floor(Date.now() / 1000) + 3600 }), token_type: 'Bearer', expires_in: 3600 });
      },
    });
    const info = { name: 'synthetic', version: '0.0.0' };
    server.route(`GET ${OMNI}/apiinfo`, (_q, res) => json(res, 200, info));
    const c = client();
    const ac = new AbortController();
    const aborted = rejection(c.omni.apiInfo({ signal: ac.signal }));
    const other = c.omni.apiInfo();
    await tokenSeen;
    const t0 = performance.now();
    ac.abort();
    narrow(await aborted, 'cancelled');
    expect(performance.now() - t0).toBeLessThan(BOUND_MS);
    release();
    await expect(other).resolves.toMatchObject(info);
    expect(server.tokenRequests()).toHaveLength(1);
  });
});
