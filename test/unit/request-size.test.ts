// Optional request-size limit for send and validate (FR-042, data-model ClientOptions.maxRequestBytes).
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const TYPES = ['invoices', 'letters'] as const;
const OPS = ['send', 'validate'] as const;
type Type = (typeof TYPES)[number];
type Op = (typeof OPS)[number];

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = (maxRequestBytes?: number) => {
  const c = createClient({
    environment: 'test',
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    ...(maxRequestBytes === undefined ? {} : { maxRequestBytes }),
    credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);

// Synthetic attachments: one large, one small; sizes are decoded bytes.
const BIG = { filename: 'large-attachment.pdf', bytes: Buffer.alloc(48_000, 0x41) };
const SMALL = { filename: 'small-attachment.pdf', bytes: Buffer.from('%PDF-1.4 synthetic') };
const requestOf = (type: Type) => {
  const refs = [SMALL, BIG].map((p) => ({ attachment: { embeddedDocumentBinaryObject: { filename: p.filename, mimeCode: 'application/pdf', value: p.bytes.toString('base64') } } }));
  const documentHeader = { timeStamp: '2026-01-01T00:00:00Z' };
  return {
    actionId: randomUUID() as string,
    consignmentId: `cons-${randomUUID().slice(0, 8)}`,
    document: type === 'invoices' ? { documentHeader, invoice: { additionalDocumentReference: refs } } : { documentHeader, letter: { additionalReference: refs } },
  };
};
const call = (c: StralforsClient, type: Type, op: Op, req = requestOf(type)) => (c.omni[type][op] as (r: unknown) => Promise<unknown>)(req);
/** UTF-8 size of the body the operation serialises; validate swaps in a 36-character throw-away id. */
const bodyBytes = (op: Op, req: ReturnType<typeof requestOf>) =>
  Buffer.byteLength(JSON.stringify({ actionId: req.actionId, consignmentId: op === 'send' ? req.consignmentId : randomUUID(), document: req.document }));
const route = (type: Type, op: Op) => {
  if (op === 'send') server.route(`POST ${OMNI}/${type}/false`, (_q, res) => {
    res.writeHead(201);
    res.end();
  });
  else server.route(`PUT ${OMNI}/${type}/validate`, (_q, res) => json(res, 200, { guid: randomUUID(), isTest: true }));
};

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
  await server?.close();
});

describe.each(TYPES)('%s', (type) => {
  describe.each(OPS)('%s', (op) => {
    it('FR-042: off by default; a large body is sent', async () => {
      server = await startServer(pki);
      route(type, op);
      await expect(call(client(), type, op)).resolves.toBeDefined();
      expect(server.apiRequests()).toHaveLength(1);
    });

    it('FR-042: a body within maxRequestBytes is sent', async () => {
      server = await startServer(pki);
      route(type, op);
      await expect(call(client(1_000_000), type, op)).resolves.toBeDefined();
      expect(server.apiRequests()).toHaveLength(1);
    });

    it('FR-042: a body over maxRequestBytes -> request_invalid naming the largest attachment by file name and size, no request', async () => {
      server = await startServer(pki);
      route(type, op);
      const e = narrow(await rejection(call(client(16_000), type, op)), 'request_invalid');
      const named = JSON.stringify(e.fields);
      expect(named).toContain(BIG.filename);
      expect(named).toContain(String(BIG.bytes.length));
      expect(e.outcome).toBe(op === 'send' ? 'not_sent' : undefined);
      expect(server.apiRequests()).toHaveLength(0);
    });

    it('FR-042: a body of exactly maxRequestBytes is sent', async () => {
      server = await startServer(pki);
      route(type, op);
      const req = requestOf(type);
      await expect(call(client(bodyBytes(op, req)), type, op, req)).resolves.toBeDefined();
      expect(server.apiRequests()).toHaveLength(1);
    });

    it('FR-042: a body one byte over maxRequestBytes -> request_invalid, no request', async () => {
      server = await startServer(pki);
      route(type, op);
      const req = requestOf(type);
      narrow(await rejection(call(client(bodyBytes(op, req) - 1), type, op, req)), 'request_invalid');
      expect(server.apiRequests()).toHaveLength(0);
    });

    it('FR-042: the size refusal names the attachments largest first as `<filename> (<n> bytes)`', async () => {
      server = await startServer(pki);
      const e = narrow(await rejection(call(client(16_000), type, op)), 'request_invalid');
      expect(e.fields).toEqual([`${BIG.filename} (${BIG.bytes.length} bytes)`, `${SMALL.filename} (${SMALL.bytes.length} bytes)`]);
    });
  });
});
