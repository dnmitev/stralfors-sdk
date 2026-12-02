// Local Track & Trace query check: exactly one of invoice number, external document reference
// and document id (FR-021, Story 6 #1, data-model TrackQuery). Nothing is sent when it fails.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const SEARCH = '/rest/outputmanagement/tracktrace/v1/document/documents';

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
const search = (q: unknown) => client().tracking.search(q as never);
const history = (id: unknown) => client().tracking.history(id as never);

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close()));
  await server?.close();
});

const routeSearch = async () => {
  server = await startServer(pki);
  server.route(`GET ${SEARCH}`, (_q, res) => json(res, 200, { documents: [], lastDocuments: true }));
};

describe('tracking search query (FR-021, Story 6 #1)', () => {
  const inv = `INV-${randomUUID()}`;
  const ext = `ext-${randomUUID()}`;
  const doc = randomUUID();

  it.each<[string, Record<string, unknown>]>([
    ['invoiceNumber', { invoiceNumber: inv }],
    ['extDocumentId', { extDocumentId: ext }],
    ['documentId', { documentId: doc }],
    ['invoiceNumber with paging and a channel filter', { invoiceNumber: inv, lastDocumentId: doc, channelId: 9 }],
    ['invoiceNumber with the other keys explicitly undefined', { invoiceNumber: inv, extDocumentId: undefined, documentId: undefined }],
  ])('FR-021: exactly one key (%s) passes and is sent', async (_label, q) => {
    await routeSearch();
    await expect(search(q)).resolves.toEqual({ documents: [], lastDocuments: true });
    expect(server.apiRequests()).toHaveLength(1);
  });

  it.each<[string, unknown]>([
    ['no key', {}],
    ['only paging and a channel filter', { lastDocumentId: doc, channelId: 9 }],
    ['invoiceNumber and extDocumentId', { invoiceNumber: inv, extDocumentId: ext }],
    ['invoiceNumber and documentId', { invoiceNumber: inv, documentId: doc }],
    ['extDocumentId and documentId', { extDocumentId: ext, documentId: doc }],
    ['all three keys', { invoiceNumber: inv, extDocumentId: ext, documentId: doc }],
    ['null', null],
    ['a string', inv],
  ])('Story 6 #1: %s -> request_invalid from tracking.search, nothing sent', async (_label, q) => {
    await routeSearch();
    const e = narrow(await rejection(search(q)), 'request_invalid');
    expect(e.operation).toBe('tracking.search');
    expect(e.retryable).toBe(false);
    expect(server.requests).toHaveLength(0);
  });

  it('FR-021: rejected key values never appear in the error', async () => {
    await routeSearch();
    const e = narrow(await rejection(search({ invoiceNumber: inv, extDocumentId: ext })), 'request_invalid');
    const text = `${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`;
    expect(text).not.toContain(inv);
    expect(text).not.toContain(ext);
  });
});

describe('tracking search field checks (FR-021)', () => {
  const ALL = ['documentId', 'extDocumentId', 'invoiceNumber'];
  const planted = `PLANTED-${randomUUID()}`;

  it.each<[string, unknown]>([
    ['no key', {}],
    ['two keys', { invoiceNumber: planted, documentId: randomUUID() }],
  ])('FR-021: %s -> fields name the three query keys', async (_label, q) => {
    await routeSearch();
    const e = narrow(await rejection(search(q)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(ALL);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['an empty invoiceNumber', { invoiceNumber: '' }, 'invoiceNumber'],
    ['a numeric invoiceNumber', { invoiceNumber: 12345 }, 'invoiceNumber'],
    ['an empty extDocumentId', { extDocumentId: '' }, 'extDocumentId'],
    ['a whitespace-only invoiceNumber', { invoiceNumber: '   ' }, 'invoiceNumber'],
    ['a whitespace-only extDocumentId', { extDocumentId: '\t' }, 'extDocumentId'],
    ['a whitespace-only documentId', { documentId: ' \n ' }, 'documentId'],
    ['a null documentId', { documentId: null }, 'documentId'],
    ['an object documentId', { documentId: { planted } }, 'documentId'],
    ['an empty lastDocumentId', { invoiceNumber: planted, lastDocumentId: '' }, 'lastDocumentId'],
    ['a numeric lastDocumentId', { invoiceNumber: planted, lastDocumentId: 7 }, 'lastDocumentId'],
    ['a whitespace-only lastDocumentId', { invoiceNumber: planted, lastDocumentId: ' \t ' }, 'lastDocumentId'],
    ['a fractional channelId', { invoiceNumber: planted, channelId: 9.5 }, 'channelId'],
    ['a string channelId', { invoiceNumber: planted, channelId: '9' }, 'channelId'],
  ])('FR-021: %s -> request_invalid naming only that field, nothing sent', async (_label, q, field) => {
    await routeSearch();
    const e = narrow(await rejection(search(q)), 'request_invalid');
    expect(e.fields).toEqual([field]);
    expect(`${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`).not.toContain(planted);
    expect(server.requests).toHaveLength(0);
  });
});

describe('tracking history id (FR-021)', () => {
  const HISTORY = '/rest/outputmanagement/tracktrace/v1/document';

  it.each<[string, unknown]>([
    ['an empty id', ''],
    ['a whitespace-only id', '  \n'],
    ['a numeric id', 42],
    ['null', null],
    ['undefined', undefined],
  ])('FR-021: %s -> request_invalid naming documentId from tracking.history, nothing sent', async (_label, id) => {
    server = await startServer(pki);
    const e = narrow(await rejection(history(id)), 'request_invalid');
    expect(e.fields).toEqual(['documentId']);
    expect(e.operation).toBe('tracking.history');
    expect(server.requests).toHaveLength(0);
  });

  it('FR-021: a rejected id value never appears in the error', async () => {
    server = await startServer(pki);
    const planted = { planted: `PLANTED-${randomUUID()}` };
    const e = narrow(await rejection(history(planted)), 'request_invalid');
    expect(`${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`).not.toContain(planted.planted);
  });

  it('FR-021: the id is percent-encoded into one path segment with no query string', async () => {
    server = await startServer(pki);
    const encoded = `${HISTORY}/a%2Fb%3Fc/documentinfohistory`;
    server.route(`GET ${encoded}`, (_q, res) => json(res, 200, { status: 'Delivered' }));
    await client().tracking.history('a/b?c');
    expect(server.apiRequests().map((r) => r.url)).toEqual([encoded]);
  });
});
