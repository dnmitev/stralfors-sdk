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
