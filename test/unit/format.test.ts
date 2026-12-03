// Formatting helpers from the `/helpers` entry (FR-015, FR-038, Story 3 #7).
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { formatTimestamp, pdfAttachment } from '../../src/helpers.ts';
import { createClient, type InvoiceDocument, type SendRequest, type StralforsClient } from '../../src/index.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { startServer, type TestServer } from '../helpers/server.ts';

describe('formatTimestamp (FR-015)', () => {
  it('FR-015: YYYY-MM-DDTHH:mm:ssZ in UTC with a literal Z and no milliseconds (D-OMNI-TIMESTAMP)', () => {
    expect(formatTimestamp(new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 678)))).toBe('2026-01-02T03:04:05Z');
  });

  it('FR-015: milliseconds are dropped, not rounded up', () => {
    expect(formatTimestamp(new Date('2026-12-31T23:59:59.999Z'))).toBe('2026-12-31T23:59:59Z');
  });

  it('FR-015: a whole second gets no fraction', () => {
    expect(formatTimestamp(new Date('2026-06-15T12:00:00.000Z'))).toBe('2026-06-15T12:00:00Z');
  });
});

describe('pdfAttachment (FR-038)', () => {
  const bytes = new Uint8Array(Buffer.from(`%PDF-1.4 synthetic ${randomUUID()}`));

  it('FR-038: object holds file name, PDF media type and base64 content', () => {
    expect(pdfAttachment(bytes, 'invoice-0001.pdf').object).toEqual({ filename: 'invoice-0001.pdf', mimeCode: 'application/pdf', value: Buffer.from(bytes).toString('base64') });
  });

  it('FR-038: sha256 is the lowercase hex SHA-256 of the bytes and size their length', () => {
    const r = pdfAttachment(bytes, 'invoice-0001.pdf');
    expect({ sha256: r.sha256, size: r.size }).toEqual({ sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length });
  });
});

describe('pdfAttachment and the send receipt (Story 3 #7)', () => {
  let pki: Pki;
  let server: TestServer;
  let client: StralforsClient;
  beforeAll(() => {
    pki = generatePki();
  });
  afterAll(() => pki.cleanup());
  afterEach(async () => {
    await client?.close().catch(() => {});
    await server?.close();
  });

  it('Story 3 #7, FR-038: the helper digest equals the receipt digest for the same bytes', async () => {
    server = await startServer(pki);
    server.route('POST /rest/outputmanagement/apiomni/v2/invoices/false', (_q, res) => {
      res.writeHead(201);
      res.end();
    });
    client = createClient({
      environment: 'test',
      baseUrl: server.url,
      ca: pki.ca,
      credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
    });
    const pdf = pdfAttachment(new Uint8Array(Buffer.from(`%PDF-1.4 synthetic ${randomUUID()}`)), 'invoice-0002.pdf');
    const req: SendRequest<InvoiceDocument> = {
      actionId: randomUUID(),
      consignmentId: `cons-${randomUUID().slice(0, 8)}`,
      document: { documentHeader: {}, invoice: { additionalDocumentReference: [{ attachment: { embeddedDocumentBinaryObject: pdf.object } }] } },
    };
    const receipt = await client.omni.invoices.send(req);
    expect(receipt.attachments).toEqual([{ filename: 'invoice-0002.pdf', sha256: pdf.sha256, size: pdf.size }]);
  });
});
