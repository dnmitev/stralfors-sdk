// Validate (dry run) through the public client against the local mTLS server
// (Story 2 #1-#10, FR-002, FR-006, FR-007, FR-008, FR-010).
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const TYPES = ['invoices', 'letters'] as const;
type Type = (typeof TYPES)[number];

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = (environment: 'test' | 'prod' = 'test', clientId = `client-${randomUUID()}`) => {
  const c = createClient({
    environment,
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    credentials: { clientId, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);

// Synthetic requests; the body parts carry placeholder values only.
const requestOf = (type: Type) => {
  const header = { timeStamp: '2026-01-01T00:00:00Z', sTT: { externalDocId: 'ext-0001' } };
  return {
    actionId: randomUUID() as string,
    consignmentId: `cons-${randomUUID().slice(0, 8)}`,
    document: type === 'invoices' ? { documentHeader: header, invoice: { invoiceTypeCode: '380', issueDate: '2026-01-01' } } : { documentHeader: header, letter: {} },
  };
};
// validate takes SendRequest<D>; the synthetic body parts are cast to the document type of `type`.
const validate = (c: StralforsClient, type: Type, req: ReturnType<typeof requestOf>) =>
  type === 'invoices' ? c.omni.invoices.validate(req as never) : c.omni.letters.validate(req as never);
const sent = (i = 0) => JSON.parse(server.apiRequests()[i]!.body) as Record<string, unknown>;
const dryRunAnswer = (extra: Record<string, unknown> = {}) => ({ guid: randomUUID(), isTest: true, document: { echoed: true }, ...extra });
/** Every way a consumer could see an error's content. */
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

describe.each(TYPES)('%s validate (Story 2 #10)', (type) => {
  const VALIDATE = `${OMNI}/${type}/validate`;

  it('Story 2 #3, FR-006, FR-007, D-OMNI-DRYRUN-RESERVES-ID: dry run with a generated throw-away consignment id, reported in the result', async () => {
    server = await startServer(pki);
    const answer = dryRunAnswer();
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, answer));
    const req = requestOf(type);
    const callerId = req.consignmentId;
    const result = await validate(client(), type, req);

    const entry = server.apiRequests()[0]!;
    expect(entry.method).toBe('PUT');
    expect(new URL(entry.url, 'https://x').search).toBe('?test=true');
    const body = sent();
    expect(body['consignmentId']).not.toBe(callerId);
    expect(entry.body).not.toContain(callerId);
    expect(body).toEqual({ actionId: req.actionId, consignmentId: result.consignmentIdUsed, document: req.document });
    expect(result.consignmentIdUsed.length).toBeGreaterThanOrEqual(10);
    expect(result.consignmentIdUsed.length).toBeLessThanOrEqual(50);
    expect(result).toMatchObject({ ok: true, guid: answer.guid, isTest: true, document: answer.document });
    expect(req.consignmentId).toBe(callerId);
  });

  it('Story 2 #3, FR-007: each validate generates a fresh consignment id', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, dryRunAnswer()));
    const c = client();
    const req = requestOf(type);
    const a = await validate(c, type, req);
    const b = await validate(c, type, req);
    expect(a.consignmentIdUsed).not.toBe(b.consignmentIdUsed);
    expect([sent(0)['consignmentId'], sent(1)['consignmentId']]).toEqual([a.consignmentIdUsed, b.consignmentIdUsed]);
  });

  it('Story 2 #4, FR-010, D-OMNI-DOUBLE-ENCODED: a JSON-string answer is unwrapped like a plain object', async () => {
    server = await startServer(pki);
    const answer = dryRunAnswer();
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, JSON.stringify(JSON.stringify(answer))));
    const result = await validate(client(), type, requestOf(type));
    expect(result).toMatchObject({ ok: true, guid: answer.guid, isTest: true, document: answer.document });
  });

  it('Story 2 #1, #2, FR-008: a failing local check -> request_invalid before any request', async () => {
    server = await startServer(pki);
    const req = { ...requestOf(type), actionId: 'agreement-0001', consignmentId: 'short' };
    const e = narrow(await rejection(validate(client(), type, req)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(['actionId', 'consignmentId']);
    expect(server.requests).toHaveLength(0);
  });

  it('Story 2 #5, D-OMNI-FAULT-PARAMS: composite fault -> validation_failed with violations', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) =>
      json(res, 400, {
        compositeFault: {
          faults: [
            {
              faultCode: '',
              faultMessage: '',
              paramValues: [
                { param: '#1042:Kivra:documentHeader.channelMetadata.kivra.subject', value: 'Required | Max length 140' },
                { param: '#2001:documentHeader.sTT.externalDocId', value: 'Pattern ^[a-zA-Z0-9-_.]+$' },
              ],
            },
          ],
        },
      }),
    );
    const e = narrow(await rejection(validate(client(), type, requestOf(type))), 'validation_failed');
    expect(e.violations).toEqual([
      { ruleId: '1042', tag: 'Kivra', path: 'documentHeader.channelMetadata.kivra.subject', criteria: ['Required', 'Max length 140'] },
      { ruleId: '2001', path: 'documentHeader.sTT.externalDocId', criteria: ['Pattern ^[a-zA-Z0-9-_.]+$'] },
    ]);
    expect(e.operation).toBe(`omni.${type}.validate`);
  });

  it('Story 2 #6, D-OMNI-FAULT-PARAMS, D-OMNI-ENGINE-EXCEPTION: engine-exception text is removed, flagged serverFault, and its ids do not leak', async () => {
    server = await startServer(pki);
    const planted = randomUUID();
    server.route(`PUT ${VALIDATE}`, (_q, res) =>
      json(res, 400, {
        compositeFault: { faults: [{ faultCode: '', paramValues: [{ param: '#77:documentHeader.timeStamp', value: `Required | Unexpected error occurred for request ${planted}` }] }] },
      }),
    );
    const e = narrow(await rejection(validate(client(), type, requestOf(type))), 'validation_failed');
    expect(e.violations).toEqual([{ ruleId: '77', path: 'documentHeader.timeStamp', criteria: ['Required'], serverFault: true }]);
    for (const text of surfaces(e)) expect(text).not.toContain(planted);
  });

  it('Story 2 #7, D-OMNI-PROBLEM-DETAILS: problem details -> bad_request with fields and traceId', async () => {
    server = await startServer(pki);
    const traceId = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    server.route(`PUT ${VALIDATE}`, (_q, res) =>
      json(res, 400, { title: 'One or more validation errors occurred.', status: 400, traceId, errors: { '$.document.invoice.issueDate': ['invalid'], dto: ['required'] } }, {
        'content-type': 'application/problem+json; charset=utf-8',
      }),
    );
    const e = narrow(await rejection(validate(client(), type, requestOf(type))), 'bad_request');
    expect(e.fields).toEqual(['document.invoice.issueDate']);
    expect(e.traceId).toBe(traceId);
  });

  it('Story 2 #8, SC-004: unknown agreement -> agreement_not_found; neither agreement id nor client id leaks', async () => {
    server = await startServer(pki);
    const clientId = `client-${randomUUID()}`;
    const req = requestOf(type);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 404, { message: `Agreement ${req.actionId} not found for client ${clientId}` }));
    const e = narrow(await rejection(validate(client('test', clientId), type, req)), 'agreement_not_found');
    for (const text of surfaces(e)) {
      expect(text).not.toContain(req.actionId);
      expect(text).not.toContain(clientId);
    }
  });

  it.each([
    ['isTest missing', dryRunAnswer({ isTest: undefined })],
    ['isTest false', dryRunAnswer({ isTest: false })],
    ['isTest the string "true"', dryRunAnswer({ isTest: 'true' })],
    ['an empty body', ''],
  ])('Story 2 #9, FR-006: a PROD answer with %s -> not_dry_run', async (_label, answer) => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, answer));
    const e = narrow(await rejection(validate(client('prod'), type, requestOf(type))), 'not_dry_run');
    expect(e.retryable).toBe(false);
  });

  it('Story 2 #9, FR-006: a PROD answer with isTest true -> ok', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, dryRunAnswer()));
    await expect(validate(client('prod'), type, requestOf(type))).resolves.toMatchObject({ ok: true, isTest: true });
  });

  it('FR-006: on TEST an answer without isTest is not refused (the proof is required on PROD only)', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 200, dryRunAnswer({ isTest: undefined })));
    await expect(validate(client('test'), type, requestOf(type))).resolves.toMatchObject({ ok: true });
  });

  it('FR-025: a self-referential document -> request_invalid, not a RangeError, nothing sent', async () => {
    server = await startServer(pki);
    const req = requestOf(type);
    const body = (req.document as unknown as Record<string, Record<string, unknown>>)[type === 'invoices' ? 'invoice' : 'letter']!;
    body['self'] = body;
    narrow(await rejection(validate(client(), type, req)), 'request_invalid');
    expect(server.requests).toHaveLength(0);
  });

  it('FR-002: a 401 on validate -> fresh token and exactly one repeat', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`PUT ${VALIDATE}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, dryRunAnswer())));
    await expect(validate(client(), type, requestOf(type))).resolves.toMatchObject({ ok: true });
    expect(server.tokenRequests()).toHaveLength(2);
    expect(server.apiRequests()).toHaveLength(2);
  });

  it('FR-002: a second 401 on validate -> auth, no further repeat', async () => {
    server = await startServer(pki);
    server.route(`PUT ${VALIDATE}`, (_q, res) => json(res, 401, {}));
    narrow(await rejection(validate(client(), type, requestOf(type))), 'auth');
    expect(server.apiRequests()).toHaveLength(2);
  });
});
