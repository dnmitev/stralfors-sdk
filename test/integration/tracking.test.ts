// Track & Trace raw operations through the public client against the local mTLS server
// (Story 6 #2, #5, #7, FR-021, FR-023, FR-034; D-TT-NULL-DOCUMENTS).
// Raw answers come back complete, recipient fields and free text included; only the helper masks.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type RequestEvent, type StralforsClient } from '../../src/index.ts';
import { trackedDocument } from '../../src/helpers.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const TRACK = '/rest/outputmanagement/tracktrace/v1/document';
const SEARCH = `${TRACK}/documents`;
const HISTORY = (id: string) => `${TRACK}/${id}/documentinfohistory`;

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
const query = (url: string) => Object.fromEntries(new URL(url, 'https://x').searchParams);

/** Free text planted at run time; stands in for recipient data in vendor comments and history messages. */
const freeText = () => `Delivered to RECIPIENT-CANARY-${randomUUID()}`;
const rawDoc = (invoiceNumber: string, comment = freeText()) => ({
  documentId: randomUUID(),
  extDocumentId: `ext-${randomUUID()}`,
  invoiceNumber,
  receiverName: `NAME-CANARY-${randomUUID()}`,
  receiverAddress: `ADDR-CANARY-${randomUUID()}`,
  vendorNewField: { nested: `NEW-CANARY-${randomUUID()}` },
  channels: [
    { channelId: 9, channelName: 'eBrev/WeMail', status: 'Delivered', statusComments: [{ status: 'Delivered', dateTime: '2030-01-02T03:04:05Z', comment }] },
  ],
});
const rawHistory = (message: string) => ({
  status: 'Delivered',
  receiverName: `NAME-CANARY-${randomUUID()}`,
  channels: [
    {
      channelId: 9,
      channelName: 'eBrev/WeMail',
      status: 'Delivered',
      deliveryDocuments: [{ deliveryDocumentId: randomUUID(), statusHistory: [{ dateTime: '2030-01-02T03:04:05Z', message }] }],
    },
  ],
});

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe('tracking.search (FR-021)', () => {
  it('FR-021: sends one GET with the key, paging and channel filter as query parameters', async () => {
    server = await startServer(pki);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [], lastDocuments: true }));
    const invoiceNumber = `INV-${randomUUID()}`;
    const lastDocumentId = randomUUID();
    await client().tracking.search({ invoiceNumber, lastDocumentId, channelId: 9 });
    const [sent] = server.apiRequests();
    expect(sent!.method).toBe('GET');
    expect(new URL(sent!.url, 'https://x').pathname).toBe(SEARCH);
    expect(query(sent!.url)).toEqual({ invoiceNumber, lastDocumentId, channelId: '9' });
  });

  it.each([
    ['extDocumentId', `ext-${randomUUID()}`],
    ['documentId', randomUUID()],
  ] as const)('FR-021: a search by %s sends only that key', async (key, value) => {
    server = await startServer(pki);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [], lastDocuments: true }));
    await client().tracking.search({ [key]: value } as never);
    expect(query(server.apiRequests()[0]!.url)).toEqual({ [key]: value });
  });

  it('Story 6 #2, D-TT-NULL-DOCUMENTS: documents null -> an empty page, not a schema error', async () => {
    server = await startServer(pki);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: null, lastDocuments: true }));
    await expect(client().tracking.search({ invoiceNumber: `INV-${randomUUID()}` })).resolves.toEqual({ documents: [], lastDocuments: true });
  });

  it('Story 6 #5, D-TT-IDS-NOT-FROM-SEND: several documents for one invoice number -> all returned in server order', async () => {
    server = await startServer(pki);
    const invoiceNumber = `INV-${randomUUID()}`;
    const docs = [rawDoc(invoiceNumber), rawDoc(invoiceNumber), rawDoc(invoiceNumber)];
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: docs, lastDocuments: false }));
    const page = await client().tracking.search({ invoiceNumber });
    expect(page.documents.map((d) => d.documentId)).toEqual(docs.map((d) => d.documentId));
    expect(page.lastDocuments).toBe(false);
  });

  it('FR-023, FR-034: the raw page is returned complete, recipient fields, comments and unknown fields kept', async () => {
    server = await startServer(pki);
    const body = { documents: [rawDoc(`INV-${randomUUID()}`)], lastDocuments: true, vendorPageField: 'kept' };
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, body));
    await expect(client().tracking.search({ invoiceNumber: body.documents[0]!.invoiceNumber })).resolves.toEqual(body);
  });

  it('FR-028: a page without lastDocuments -> schema naming the path only, from tracking.search', async () => {
    server = await startServer(pki);
    const doc = rawDoc(`INV-${randomUUID()}`);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [doc] }));
    const e = narrow(await rejection(client().tracking.search({ invoiceNumber: doc.invoiceNumber })), 'schema');
    expect(e.operation).toBe('tracking.search');
    expect(e.paths).toContain('lastDocuments');
    expect(`${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`).not.toContain(doc.receiverName);
  });
});

describe('tracking.history (FR-021)', () => {
  it('FR-021: GETs the history path of the document id', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${HISTORY(id)}`, (_q, res) => json(res, 200, rawHistory('Delivered')));
    await client().tracking.history(id);
    const [sent] = server.apiRequests();
    expect(sent!.method).toBe('GET');
    expect(sent!.url).toBe(HISTORY(id));
  });

  it('Story 6 #7, FR-023, FR-034: the raw history is returned complete, free text unchanged', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    const body = rawHistory(freeText());
    server.route(`GET ${HISTORY(id)}`, (_q, res) => json(res, 200, body));
    await expect(client().tracking.history(id)).resolves.toEqual(body);
  });

  it('FR-028: a non-object history -> schema from tracking.history', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    server.route(`GET ${HISTORY(id)}`, (_q, res) => json(res, 200, '[1,2]'));
    const e = narrow(await rejection(client().tracking.history(id)), 'schema');
    expect(e.operation).toBe('tracking.history');
  });
});

const withFields = (fields: Record<string, unknown>) => {
  const doc = rawDoc(`INV-${randomUUID()}`);
  Object.assign(doc, fields.doc);
  Object.assign(doc.channels[0]!, fields.channel);
  return { documents: [doc], lastDocuments: true };
};

describe('tracking response shape (phase-11 audit findings 5, 6)', () => {
  it('FR-031: phase-11 audit finding 5: a nested history with statusHistory not an array -> schema', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    const body = rawHistory('Delivered');
    (body.channels[0]!.deliveryDocuments[0] as Record<string, unknown>).statusHistory = 'not-an-array';
    server.route(`GET ${HISTORY(id)}`, (_q, res) => json(res, 200, body));
    const e = narrow(await rejection(client().tracking.history(id)), 'schema');
    expect(e.operation).toBe('tracking.history');
  });

  it('FR-031: phase-11 audit finding 5: a well-formed nested history passes', async () => {
    server = await startServer(pki);
    const id = randomUUID();
    const body = rawHistory('Delivered');
    server.route(`GET ${HISTORY(id)}`, (_q, res) => json(res, 200, body));
    await expect(client().tracking.history(id)).resolves.toEqual(body);
  });

  it('FR-043: phase-11 audit finding 6: lastChange, fileId, documentKeyId, deliveryTime and pages pass through', async () => {
    server = await startServer(pki);
    const body = withFields({
      doc: { lastChange: '2030-01-02T03:04:05Z', fileId: 7, documentKeyId: 8 },
      channel: { deliveryTime: '2030-01-03T00:00:00Z', pages: 2 },
    });
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, body));
    await expect(client().tracking.search({ documentId: randomUUID() })).resolves.toEqual(body);
  });

  it.each([
    ['lastChange', { doc: { lastChange: 5 } }],
    ['fileId', { doc: { fileId: `file-${randomUUID()}` } }],
    ['documentKeyId', { doc: { documentKeyId: 'x' } }],
    ['deliveryTime', { channel: { deliveryTime: 5 } }],
    ['pages', { channel: { pages: 'two' } }],
  ] as const)('FR-043: phase-11 audit finding 6: a wrong type for %s -> schema', async (_name, fields) => {
    server = await startServer(pki);
    const body = withFields(fields);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, body));
    const e = narrow(await rejection(client().tracking.search({ documentId: randomUUID() })), 'schema');
    expect(e.operation).toBe('tracking.search');
  });
});

describe('raw operations never run the helper (FR-034)', () => {
  it('Story 6 #7: free text the raw search keeps is absent from trackedDocument output', async () => {
    server = await startServer(pki);
    const comment = freeText();
    const doc = rawDoc(`INV-${randomUUID()}`, comment);
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [doc], lastDocuments: true }));
    const page = await client().tracking.search({ invoiceNumber: doc.invoiceNumber });
    expect(JSON.stringify(page)).toContain(comment);
    expect(JSON.stringify(trackedDocument(page.documents[0]!))).not.toContain(comment);
  });

  it('Story 6 #7, FR-034: a free-text channel status is returned unchanged by the raw search', async () => {
    server = await startServer(pki);
    const status = freeText();
    const doc = { ...rawDoc(`INV-${randomUUID()}`), channels: [{ channelId: 9, channelName: 'eBrev/WeMail', status }] };
    server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [doc], lastDocuments: true }));
    const page = await client().tracking.search({ invoiceNumber: doc.invoiceNumber });
    expect(page.documents[0]!.channels![0]!.status).toBe(status);
  });
});

describe('tracking 401 replay', () => {
  it.each(['search', 'history'] as const)('FR-021: %s answered 401 then 200 -> resolves after one GET replay', async (op) => {
    server = await startServer(pki);
    const id = randomUUID();
    const body = op === 'search' ? { documents: [], lastDocuments: true } : rawHistory('Delivered');
    let n = 0;
    server.route(`GET ${op === 'search' ? SEARCH : HISTORY(id)}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, body)));
    const events: RequestEvent[] = [];
    const c = client((e) => events.push(e));
    await expect(op === 'search' ? c.tracking.search({ documentId: id }) : c.tracking.history(id)).resolves.toEqual(body);
    expect(server.apiRequests().map((r) => r.method)).toEqual(['GET', 'GET']);
    expect(events.at(-1)).toMatchObject({ operation: `tracking.${op}`, method: 'GET', status: 200, retried: true });
  });
});
