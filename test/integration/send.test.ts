// Send through the public client against the local mTLS server
// (Story 3 #1-#7, SC-007, FR-009, FR-035, edge case "test flag").
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow, type Kind } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const API_INFO = `${OMNI}/apiinfo`;
const TYPES = ['invoices', 'letters'] as const;
type Type = (typeof TYPES)[number];
const SEND = (type: Type, flag: boolean) => `${OMNI}/${type}/${String(flag)}`;

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = (extra: Partial<Parameters<typeof createClient>[0]> = {}) => {
  const c = createClient({
    ...extra,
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

// Synthetic PDF-like bytes; never a real document.
const PDFS = [
  { filename: 'attachment-a.pdf', bytes: Buffer.from(`%PDF-1.4 synthetic ${randomUUID()}`) },
  { filename: 'attachment-b.pdf', bytes: Buffer.from(`%PDF-1.4 synthetic ${randomUUID()} ${'x'.repeat(300)}`) },
];
const EMBEDDED = PDFS.map((p) => ({ attachment: { embeddedDocumentBinaryObject: { filename: p.filename, mimeCode: 'application/pdf', value: p.bytes.toString('base64') } } }));
const DIGESTS = PDFS.map((p) => ({ filename: p.filename, sha256: createHash('sha256').update(p.bytes).digest('hex'), size: p.bytes.length }));

const requestOf = (type: Type) => {
  const embedded = structuredClone(EMBEDDED); // cases below edit the request; keep the shared list intact
  const documentHeader = { timeStamp: '2026-01-01T00:00:00Z', sTT: { externalDocId: 'ext-0001' } };
  return {
    actionId: randomUUID() as string,
    consignmentId: `cons-${randomUUID().slice(0, 8)}`,
    document:
      type === 'invoices'
        ? { documentHeader, invoice: { invoiceTypeCode: '380', issueDate: '2026-01-01', additionalDocumentReference: embedded } }
        : { documentHeader, letter: { additionalReference: embedded } },
  };
};
// send takes SendRequest<D>; the synthetic body parts are cast to the document type of `type`.
const send = (c: StralforsClient, type: Type, req: ReturnType<typeof requestOf>, opts?: Parameters<StralforsClient['omni']['invoices']['send']>[1]) =>
  type === 'invoices' ? c.omni.invoices.send(req as never, opts) : c.omni.letters.send(req as never, opts);
const accepted = (res: Parameters<Parameters<TestServer['route']>[1]>[1]) => {
  res.writeHead(201);
  res.end();
};
const sends = () => server.apiRequests().filter((r) => r.method === 'POST');
/** Asserts a send error: kind, outcome and the attachment digests of the body (FR-009, Story 3 #7). */
const sendError = <K extends Kind>(e: unknown, kind: K, outcome: 'not_sent' | 'unknown') => {
  const err = narrow(e, kind);
  expect({ outcome: err.outcome, attachments: (err as { attachments?: unknown }).attachments }).toEqual({ outcome, attachments: DIGESTS });
  return err;
};
const surfaces = (e: unknown) => [(e as Error).message, JSON.stringify(e), inspect(e, { depth: 5 }), JSON.stringify(Object.values(e as object))];

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
});

describe.each(TYPES)('%s send', (type) => {
  it('Story 3 #1, #6, #7, FR-009: 201 -> receipt with consignmentId, externalDocId and attachment digests; the body is the caller request', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND(type, false)}`, (_q, res) => accepted(res));
    const req = requestOf(type);
    const receipt = await send(client(), type, req);
    expect(receipt).toEqual({ status: 'accepted', consignmentId: req.consignmentId, externalDocId: 'ext-0001', attachments: DIGESTS });
    expect(sends()).toHaveLength(1);
    expect(JSON.parse(sends()[0]!.body)).toEqual(req);
  });

  it.each([
    ['omitted', undefined, false],
    ['false', false, false],
    ['true', true, true],
  ] as const)('FR-035, FR-009, edge case "test flag": test %s -> exactly one true/false path segment, no query string', async (_label, test, flag) => {
    server = await startServer(pki);
    server.route(`POST ${SEND(type, flag)}`, (_q, res) => accepted(res));
    await send(client(), type, requestOf(type), test === undefined ? undefined : { test });
    expect(sends().map((r) => r.url)).toEqual([SEND(type, flag)]);
  });
});

describe('invoice send outcomes', () => {
  it('Story 3 #2, D-OMNI-DUPLICATE-WINDOW: 409 -> conflict, not_sent; no id in any error surface', async () => {
    server = await startServer(pki);
    const req = requestOf('invoices');
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) =>
      json(res, 409, { message: `Consignment ${req.consignmentId} already received for agreement ${req.actionId}` }),
    );
    const e = sendError(await rejection(send(client(), 'invoices', req)), 'conflict', 'not_sent');
    for (const text of surfaces(e)) {
      expect(text).not.toContain(req.consignmentId);
      expect(text).not.toContain(req.actionId);
    }
    expect(sends()).toHaveLength(1);
  });

  it('Story 3 #2, D-OMNI-DUPLICATE-WINDOW: the drift record documents the 35-day PROD and 7-day TEST window, test-flag sends included', () => {
    const entry = readFileSync(new URL('../../docs/drift.md', import.meta.url), 'utf8').split(/^## /m).find((s) => s.startsWith('D-OMNI-DUPLICATE-WINDOW'));
    expect(entry).toBeDefined();
    expect(entry).toMatch(/35 days/);
    expect(entry).toMatch(/7 days/);
    expect(entry).toMatch(/test/i);
  });

  it('Story 3 #3: a 400 refusal does not block a corrected resend with the same consignment id', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) =>
      n++ === 0
        ? json(res, 400, { compositeFault: { faults: [{ faultCode: '', paramValues: [{ param: '#2001:documentHeader.sTT.externalDocId', value: 'Required' }] }] } })
        : accepted(res),
    );
    const c = client();
    const req = requestOf('invoices');
    sendError(await rejection(send(c, 'invoices', req)), 'validation_failed', 'not_sent');
    await expect(send(c, 'invoices', req)).resolves.toMatchObject({ status: 'accepted', consignmentId: req.consignmentId });
    expect(sends().map((r) => JSON.parse(r.body).consignmentId)).toEqual([req.consignmentId, req.consignmentId]);
  });

  it.each([
    [400, 'bad_request', { title: 'One or more validation errors occurred.', status: 400, errors: { '$.document': ['invalid'] } }],
    [403, 'forbidden', {}],
    [404, 'agreement_not_found', { message: 'Agreement not found' }],
  ] as const)('FR-009, SC-007: %i -> %s, not_sent, exactly one request', async (status, kind, body) => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => json(res, status, body));
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'))), kind, 'not_sent');
    expect(sends()).toHaveLength(1);
  });

  it('FR-009, FR-002, SC-007: 401 -> auth, not_sent, never replayed', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => json(res, 401, {}));
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'))), 'auth', 'not_sent');
    expect(sends()).toHaveLength(1);
  });

  it.each([500, 502, 503])('Story 3 #4, FR-009, SC-007: %i -> upstream, unknown, retryable, exactly one request', async (status) => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => json(res, status, {}));
    const e = sendError(await rejection(send(client(), 'invoices', requestOf('invoices'))), 'upstream', 'unknown');
    expect(e.retryable).toBe(true);
    expect(sends()).toHaveLength(1);
  });

  it('Story 3 #4, FR-009, SC-007: timeout after the body left -> timeout, unknown, retryable, exactly one request', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, () => {}); // never answers
    const e = sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { timeoutMs: 200 })), 'timeout', 'unknown');
    expect(e.retryable).toBe(true);
    expect(sends()).toHaveLength(1);
  });

  it('Story 3 #4, FR-009, SC-007: connection reset after the body left -> upstream, unknown, retryable, exactly one request', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { status: 'active' }));
    server.route(`POST ${SEND('invoices', false)}`, (q) => {
      q.socket.destroy();
    });
    const c = client();
    await c.omni.apiInfo(); // a successful response first, so a reset is not reported as tls (D-TLS-RESET)
    const e = sendError(await rejection(send(c, 'invoices', requestOf('invoices'))), 'upstream', 'unknown');
    expect(e.retryable).toBe(true);
    expect(sends()).toHaveLength(1);
  });

  it('Story 3 #5, FR-009: aborted before the call -> cancelled, not_sent, nothing sent', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    const ac = new AbortController();
    ac.abort();
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { signal: ac.signal })), 'cancelled', 'not_sent');
    expect(sends()).toHaveLength(0);
  });

  it('Story 3 Independent Test, FR-009, SC-007: aborted after the body left -> cancelled, unknown, exactly one request', async () => {
    server = await startServer(pki);
    const ac = new AbortController();
    server.route(`POST ${SEND('invoices', false)}`, () => ac.abort()); // body fully received, never answers
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { signal: ac.signal })), 'cancelled', 'unknown');
    expect(sends()).toHaveLength(1);
  });

  it('FR-009, FR-008: a failing local check -> request_invalid, not_sent, nothing sent', async () => {
    server = await startServer(pki);
    const req = { ...requestOf('invoices'), actionId: 'agreement-0001' };
    const e = sendError(await rejection(send(client(), 'invoices', req)), 'request_invalid', 'not_sent');
    expect(e.fields).toEqual(['actionId']);
    expect(server.apiRequests()).toHaveLength(0);
  });

  it('FR-035: a non-boolean test option (string "true") -> config naming test, not_sent, nothing sent', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', true)}`, (_q, res) => accepted(res));
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    const e = sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { test: 'true' as never })), 'config', 'not_sent');
    expect(e.field).toBe('test');
    expect(server.apiRequests()).toHaveLength(0);
  });

  it('Story 3 #6, FR-009: a document without an external reference -> receipt without the externalDocId key', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    const req = requestOf('invoices');
    delete (req.document.documentHeader as { sTT?: unknown }).sTT;
    const receipt = await send(client(), 'invoices', req);
    expect('externalDocId' in receipt).toBe(false);
  });

  it('FR-009, FR-039: a 201 whose body exceeds maxBodyBytes -> too_large, unknown, exactly one request', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => json(res, 201, { pad: 'x'.repeat(4096) }));
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { maxBodyBytes: 1024 })), 'too_large', 'unknown');
    expect(sends()).toHaveLength(1);
  });

  it('FR-009, FR-025: a self-referential document -> request_invalid, not_sent, nothing sent', async () => {
    server = await startServer(pki);
    const req = requestOf('invoices');
    const body = (req.document as unknown as { invoice: Record<string, unknown> }).invoice;
    body['self'] = body;
    const e = narrow(await rejection(send(client(), 'invoices', req)), 'request_invalid');
    expect(e.outcome).toBe('not_sent');
    expect(server.requests).toHaveLength(0);
  });
});

type Req = ReturnType<typeof requestOf>;
const invoiceOf = (req: Req) => (req.document as unknown as { invoice: Record<string, unknown> & { additionalDocumentReference: unknown[] } }).invoice;
const EXTRA = Buffer.from(`%PDF-1.4 synthetic ${randomUUID()}`);
const DIGEST_CASES: [string, (r: Req) => unknown, unknown[]][] = [
    [
      // JSON.stringify writes a shared (non-cyclic) object once per reference, so the body carries it twice
      'one embedded object referenced twice is digested twice, as serialised',
      (r) => (invoiceOf(r).additionalDocumentReference = [EMBEDDED[0], EMBEDDED[0]]),
      [DIGESTS[0], DIGESTS[0]],
    ],
    ['a null object in the body is skipped', (r) => (invoiceOf(r)['projectReference'] = null), DIGESTS],
    ['a string value under another key is not digested', (r) => (invoiceOf(r)['invoiceLine'] = [{ note: { value: EXTRA.toString('base64') } }]), DIGESTS],
    [
      'an embedded object whose value is not a string is not digested',
      (r) => invoiceOf(r).additionalDocumentReference.push({ attachment: { embeddedDocumentBinaryObject: { filename: 'not-a-string.pdf', value: 42 } } }),
      DIGESTS,
    ],
    [
      'an embedded object without a filename is digested with an empty filename',
      (r) => invoiceOf(r).additionalDocumentReference.push({ attachment: { embeddedDocumentBinaryObject: { value: EXTRA.toString('base64') } } }),
      [...DIGESTS, { filename: '', sha256: createHash('sha256').update(EXTRA).digest('hex'), size: EXTRA.length }],
    ],
];

describe('Story 3 #7, FR-009: which body parts are digested', () => {
  it.each(DIGEST_CASES)('%s', async (_label, edit, expected) => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    const req = requestOf('invoices');
    edit(req);
    const receipt = await send(client(), 'invoices', req);
    expect(receipt.attachments).toEqual(expected);
  });
});

describe.each(TYPES)('%s send: non-201 success statuses', (type) => {
  it.each([
    [200, (res: Parameters<typeof accepted>[0]) => json(res, 200, {})],
    [204, (res: Parameters<typeof accepted>[0]) => { res.writeHead(204); res.end(); }],
  ] as const)('FR-009: %i -> no receipt; upstream, unknown, exactly one request', async (status, answer) => {
    server = await startServer(pki);
    server.route(`POST ${SEND(type, false)}`, (_q, res) => answer(res));
    sendError(await rejection(send(client(), type, requestOf(type))), 'upstream', 'unknown');
    expect(sends()).toHaveLength(1);
  });
});

describe('FR-009: failure during the token step -> not_sent, no API request', () => {
  it.each([
    ['token endpoint 500', 'upstream', (_q: unknown, res: Parameters<typeof accepted>[0]) => json(res, 500, {}), {}],
    ['token endpoint 401', 'auth', (_q: unknown, res: Parameters<typeof accepted>[0]) => json(res, 401, {}), {}],
    ['timeout while the token request is pending', 'timeout', () => {}, { timeoutMs: 200 }],
  ] as const)('FR-009: %s -> %s, not_sent', async (_label, kind, token, opts) => {
    server = await startServer(pki, { token });
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), opts)), kind, 'not_sent');
    expect(sends()).toHaveLength(0);
  });

  it('FR-009, Story 3 #5: abort while the token request is pending -> cancelled, not_sent', async () => {
    const ac = new AbortController();
    server = await startServer(pki, { token: () => ac.abort() });
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => accepted(res));
    sendError(await rejection(send(client(), 'invoices', requestOf('invoices'), { signal: ac.signal })), 'cancelled', 'not_sent');
    expect(sends()).toHaveLength(0);
  });
});

/** A client whose events are recorded. */
const recorder = () => {
  const events: Record<string, unknown>[] = [];
  return { events, c: client({ onEvent: (e) => events.push(e as unknown as Record<string, unknown>) }) };
};

describe('FR-027, FR-009: send events carry the attachment digests (research R19)', () => {
  it.each(TYPES)('FR-027, FR-009: %s send accepted -> event attachments equal the receipt digests', async (type) => {
    server = await startServer(pki);
    server.route(`POST ${SEND(type, false)}`, (_q, res) => accepted(res));
    const { events, c } = recorder();
    const receipt = await send(c, type, requestOf(type));
    expect(events).toHaveLength(1);
    expect(events[0]!['attachments']).toEqual(receipt.attachments);
  });

  it('FR-027, FR-009: failed send -> event attachments equal the error attachments', async () => {
    server = await startServer(pki);
    server.route(`POST ${SEND('invoices', false)}`, (_q, res) => json(res, 503, {}));
    const { events, c } = recorder();
    const e = sendError(await rejection(send(c, 'invoices', requestOf('invoices'))), 'upstream', 'unknown');
    expect(events).toHaveLength(1);
    expect(events[0]!['attachments']).toEqual((e as { attachments?: unknown }).attachments);
  });

  it('FR-027: validate and apiInfo events have no attachments, even when the body embeds files', async () => {
    server = await startServer(pki);
    server.route(`PUT ${OMNI}/invoices/validate`, (_q, res) => json(res, 200, { guid: randomUUID(), isTest: true }));
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { status: 'active' }));
    const { events, c } = recorder();
    await c.omni.invoices.validate(requestOf('invoices') as never);
    await c.omni.apiInfo();
    expect(events.map((e) => e['operation'])).toEqual(['omni.invoices.validate', 'omni.apiInfo']);
    for (const e of events) expect('attachments' in e).toBe(false);
  });
});
