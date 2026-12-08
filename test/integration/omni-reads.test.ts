// API Omni read operations through the public client against the local mTLS server
// (Story 1 #1-#7, FR-005, FR-010, FR-011, FR-037). Rules defaults (FR-016) are pinned in phase 06.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { API_LIFECYCLE_STATES, createClient, type RequestEvent, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const TYPES = ['invoices', 'letters'] as const;
const BODY = { invoices: 'invoice', letters: 'letter' } as const;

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
    credentials: {
      clientId: `client-${randomUUID()}`,
      clientSecret: `secret-${randomUUID()}`,
      cert: pki.client.cert,
      key: pki.client.key,
      passphrase: pki.client.passphrase,
    },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);
const query = (i: number) => new URL(server.apiRequests()[i]!.url, 'https://x').searchParams;

// Synthetic example answer, a full send request; the field values are placeholders, not vendor data.
const exampleOf = (type: (typeof TYPES)[number]) => ({
  actionId: '00000000-0000-4000-8000-000000000000',
  consignmentId: 'example-consignment-0001',
  document: {
    documentHeader: { timeStamp: '2026-01-01T00:00:00Z', channelPriority: ['Print'], sTT: { externalDocId: 'ext-0001' } },
    [BODY[type]]: { id: 'example-0001', note: 'placeholder' },
  },
});

beforeAll(async () => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe('API info', () => {
  it.each(['active', 'deprecated', 'retired', 'sunset-announced'])('Story 1 #7, FR-037: lifecycle status %s is returned as given', async (status) => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/apiinfo`, (_q, res) => json(res, 200, { name: 'apiomni', version: '2.0.0', status }));
    const info = await client().omni.apiInfo();
    expect(info).toMatchObject({ name: 'apiomni', version: '2.0.0', status });
    expect((API_LIFECYCLE_STATES as readonly string[]).includes(status)).toBe(status !== 'sunset-announced');
  });
});

describe.each(TYPES)('%s reads (FR-005)', (type) => {
  const CHANNELS = `${OMNI}/${type}/channels`;

  it('Story 1 #1: listing channels twice uses exactly one token', async () => {
    server = await startServer(pki);
    server.route(`GET ${CHANNELS}`, (_q, res) => json(res, 200, ['Print', 'Kivra']));
    const c = client();
    await c.omni[type].channels();
    await c.omni[type].channels();
    expect(server.tokenRequests()).toHaveLength(1);
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('Story 1 #2: a 401 on channels -> fresh token and one repeat', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`GET ${CHANNELS}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, ['Print'])));
    await expect(client().omni[type].channels()).resolves.toMatchObject({ channels: ['Print'] });
    expect(server.tokenRequests()).toHaveLength(2);
  });

  it('Story 1 #3, D-OMNI-CHANNELS-SCOPE: channels without an agreement id -> scope client, no actionId sent', async () => {
    server = await startServer(pki);
    server.route(`GET ${CHANNELS}`, (_q, res) => json(res, 200, ['Print', 'eInvoice']));
    const list = await client().omni[type].channels();
    expect(list).toEqual({ scope: 'client', channels: ['Print', 'eInvoice'], unknown: [] });
    expect(query(0).has('actionId')).toBe(false);
  });

  it('Story 1 #3, D-OMNI-CHANNELS-SCOPE: channels with an agreement id -> scope agreement, actionId sent', async () => {
    server = await startServer(pki);
    server.route(`GET ${CHANNELS}`, (_q, res) => json(res, 200, ['Kivra']));
    const actionId = randomUUID();
    const list = await client().omni[type].channels({ actionId });
    expect(list).toEqual({ scope: 'agreement', channels: ['Kivra'], unknown: [] });
    expect(query(0).get('actionId')).toBe(actionId);
  });

  it('Story 1 #4, FR-011: an unknown channel name is kept and flagged, not rejected', async () => {
    server = await startServer(pki);
    server.route(`GET ${CHANNELS}`, (_q, res) => json(res, 200, ['Print', 'FutureChannel', 'Kivra']));
    const list = await client().omni[type].channels();
    expect(list).toEqual({ scope: 'client', channels: ['Print', 'Kivra'], unknown: ['FutureChannel'] });
  });

  it('FR-011, D-OMNI-CHANNEL-CASING: a miscased known name is returned as given and flagged', async () => {
    server = await startServer(pki);
    server.route(`GET ${CHANNELS}`, (_q, res) => json(res, 200, ['kivra']));
    const list = await client().omni[type].channels();
    expect(list).toEqual({ scope: 'client', channels: [], unknown: ['kivra'] });
  });

  it('Story 1 #6: example document as a JSON object', async () => {
    server = await startServer(pki);
    const doc = exampleOf(type);
    server.route(`GET ${OMNI}/${type}/document`, (_q, res) => json(res, 200, doc));
    await expect(client().omni[type].example({ channels: 'Print' })).resolves.toEqual(doc);
    expect(query(0).get('channels')).toBe('Print');
  });

  it('Story 1 #6, FR-010, D-OMNI-DOUBLE-ENCODED: example document as a JSON string yields the same object', async () => {
    server = await startServer(pki);
    const doc = exampleOf(type);
    server.route(`GET ${OMNI}/${type}/document`, (_q, res) => json(res, 200, JSON.stringify(JSON.stringify(doc))));
    await expect(client().omni[type].example({ channels: 'Print' })).resolves.toEqual(doc);
  });
});

describe('templates and layouts', () => {
  const templates = [
    { standardId: 0, type: { name: 'Embedded PDF' } },
    { standardId: 2, type: { name: 'Template 2' }, extra: 'kept' },
  ];

  it('Story 1 #7: invoices.templates reads /invoices/templates and keeps unknown fields', async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/invoices/templates`, (_q, res) => json(res, 200, templates));
    await expect(client().omni.invoices.templates()).resolves.toEqual(templates);
  });

  it('Story 1 #7: letters.templates reads /letters/layouts', async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/letters/layouts`, (_q, res) => json(res, 200, templates));
    await expect(client().omni.letters.templates()).resolves.toEqual(templates);
    expect(server.apiRequests()[0]!.url.split('?')[0]).toBe(`${OMNI}/letters/layouts`);
  });
});

describe('malformed answers (FR-028)', () => {
  const cases = [
    ['apiInfo', `GET ${OMNI}/apiinfo`, ['active'], (c: StralforsClient) => c.omni.apiInfo()],
    ['invoices.channels', `GET ${OMNI}/invoices/channels`, { channels: ['Print'] }, (c: StralforsClient) => c.omni.invoices.channels()],
    ['invoices.templates', `GET ${OMNI}/invoices/templates`, [1, 2], (c: StralforsClient) => c.omni.invoices.templates()],
    ['invoices.example (no body part)', `GET ${OMNI}/invoices/document`, { actionId: 'a', consignmentId: 'c', document: { documentHeader: {} } }, (c: StralforsClient) => c.omni.invoices.example({ channels: 'Print' })],
    ['letters.example (invoice body part)', `GET ${OMNI}/letters/document`, { actionId: 'a', consignmentId: 'c', document: { documentHeader: {}, invoice: {} } }, (c: StralforsClient) => c.omni.letters.example({ channels: 'Print' })],
    ['invoices.example (bare document)', `GET ${OMNI}/invoices/document`, { documentHeader: {}, invoice: {} }, (c: StralforsClient) => c.omni.invoices.example({ channels: 'Print' })],
  ] as const;

  it.each(cases)('FR-028: a malformed %s answer -> schema', async (_name, route, body, call) => {
    server = await startServer(pki);
    server.route(route, (_q, res) => json(res, 200, body));
    expect(narrow(await rejection(call(client())), 'schema').kind).toBe('schema');
  });
});

describe('schema errors keep the raw body (FR-028)', () => {
  it('FR-028: a wrong-shape invoices.example answer -> schema with rawBody readable by name, absent from every rendering', async () => {
    const sentinel = `raw-${randomUUID()}`;
    const raw = JSON.stringify({ invoice: { id: sentinel } });
    server = await startServer(pki);
    server.route(`GET ${OMNI}/invoices/document`, (_q, res) => json(res, 200, { invoice: { id: sentinel } }));
    const e = narrow(await rejection(client().omni.invoices.example({ channels: 'Print' })), 'schema');
    expect(e.rawBody).toBe(raw);
    expect(Object.keys(e)).not.toContain('rawBody');
    const rendered = `${e.message} ${JSON.stringify(e)} ${JSON.stringify({ ...e })} ${Object.keys(e).join(',')} ${inspect(e, { depth: 10 })}`;
    expect(rendered).not.toContain(sentinel);
  });
});

describe('operation names and example query (FR-027, FR-034)', () => {
  it.each(TYPES)('FR-027: %s reads report their operation names', async (type) => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/apiinfo`, (_q, res) => json(res, 200, { status: 'active' }));
    server.route(`GET ${OMNI}/${type}/channels`, (_q, res) => json(res, 200, ['Print']));
    server.route(`GET ${OMNI}/invoices/templates`, (_q, res) => json(res, 200, []));
    server.route(`GET ${OMNI}/letters/layouts`, (_q, res) => json(res, 200, []));
    server.route(`GET ${OMNI}/${type}/document`, (_q, res) => json(res, 200, exampleOf(type)));
    const ops: string[] = [];
    const c = client((e) => ops.push(e.operation));
    await c.omni.apiInfo();
    await c.omni[type].channels();
    await c.omni[type].templates();
    await c.omni[type].example({ channels: 'Print' });
    expect(ops).toEqual(['omni.apiInfo', `omni.${type}.channels`, `omni.${type}.templates`, `omni.${type}.example`]);
  });

  it('FR-034: invoices example joins channels with commas and sends defaultChannel and templateStandardId', async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/invoices/document`, (_q, res) => json(res, 200, exampleOf('invoices')));
    await client().omni.invoices.example({ channels: ['Kivra', 'Print'], defaultChannel: 'Print', templateStandardId: 2 });
    expect(Object.fromEntries(query(0))).toEqual({ channels: 'Kivra,Print', defaultChannel: 'Print', templateStandardId: '2' });
  });

  it('FR-034, FR-016: letters example sends layoutStandardId as given, no templateStandardId', async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/letters/document`, (_q, res) => json(res, 200, exampleOf('letters')));
    await client().omni.letters.example({ channels: ['Kivra', 'Print'], defaultChannel: 'Print', layoutStandardId: 2 });
    expect(Object.fromEntries(query(0))).toEqual({ channels: 'Kivra,Print', defaultChannel: 'Print', layoutStandardId: '2' });
  });
});
