// Local Channel Lookup request checks run before any request (FR-018, Story 5 #4, #8,
// data-model LookupRequest, ExtendedLookupRequest, LookupStarted.correlationId).
// Errors name top-level fields only; candidate values never appear in them.
import { randomInt, randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const LOOKUP = '/rest/outputmanagement/channellookup/v1';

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

type Plain = Record<string, unknown>;
type Extended = { candidates?: unknown; subCustomers?: unknown };
const cand = (i: number) => `19${String(i).padStart(10, '0')}`;
const plain = (): Plain => ({ channels: ['Kivra'], candidates: [cand(1)] });
const kivra = (referenceId: string) => ({ referenceId, kivraRecipient: { ssn: cand(1) } });
const extended = (): Extended => ({ candidates: [kivra('ref-1')] });
const edited = <T>(base: () => T, edit: (r: T) => void) => {
  const r = base();
  edit(r);
  return r;
};
const start = (req: unknown) => client().lookup.start(req as never);
const startExtended = (req: unknown) => client().lookup.startExtended(req as never);

beforeAll(async () => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close()));
  await server?.close();
});

const routeStarts = async () => {
  server = await startServer(pki);
  server.route(`POST ${LOOKUP}/lookup`, (_q, res) => json(res, 200, { correlationId: randomUUID() }));
  server.route(`POST ${LOOKUP}/extendedlookup`, (_q, res) => json(res, 200, { correlationId: randomUUID() }));
};

describe('plain lookup request (FR-018)', () => {
  const PASS: [string, (r: Plain) => void][] = [
    ['one channel and one candidate', () => {}],
    ['all four channels', (r) => (r.channels = ['Kivra', 'Billo', 'eInvoiceB2C', 'eInvoiceB2B'])],
    ['1000 candidates', (r) => (r.candidates = Array.from({ length: 1000 }, (_, i) => cand(i)))],
    ['a 40-character candidate', (r) => (r.candidates = ['1'.repeat(40)])],
    ['a 1-character candidate', (r) => (r.candidates = ['1'])],
  ];
  const FAIL: [string, string, (r: Plain) => void][] = [
    ['channels', 'missing', (r) => delete r.channels],
    ['channels', 'empty', (r) => (r.channels = [])],
    ['channels', 'five entries', (r) => (r.channels = ['Kivra', 'Billo', 'eInvoiceB2C', 'eInvoiceB2B', 'Kivra'])],
    ['channels', 'not an array', (r) => (r.channels = 'Kivra')],
    ['channels', 'an unknown channel name', (r) => (r.channels = ['Email'])],
    ['channels', 'a known and an unknown channel name', (r) => (r.channels = ['Kivra', 'Email'])],
    ['candidates', 'missing', (r) => delete r.candidates],
    ['candidates', 'empty', (r) => (r.candidates = [])],
    ['candidates', '1001 entries', (r) => (r.candidates = Array.from({ length: 1001 }, (_, i) => cand(i)))],
    ['candidates', 'an empty candidate', (r) => (r.candidates = [cand(1), ''])],
    ['candidates', 'a 41-character candidate', (r) => (r.candidates = ['1'.repeat(41)])],
    ['candidates', 'a non-string candidate', (r) => (r.candidates = [190000000001])],
    ['candidates', 'not an array', (r) => (r.candidates = cand(1))],
  ];

  it.each(PASS)('FR-018: %s passes and is sent', async (_label, edit) => {
    await routeStarts();
    await expect(start(edited(plain, edit))).resolves.toHaveProperty('correlationId');
    expect(server.apiRequests()).toHaveLength(1);
  });

  it.each(FAIL)('FR-018: %s %s -> request_invalid naming only that field, nothing sent', async (field, _label, edit) => {
    await routeStarts();
    const e = narrow(await rejection(start(edited(plain, edit))), 'request_invalid');
    expect(e.fields).toEqual([field]);
    expect(e.operation).toBe('lookup.start');
    expect(server.requests).toHaveLength(0);
  });

  it.each([null, 42, 'request', []])('FR-018: a non-object request (%j) -> request_invalid naming channels and candidates', async (req) => {
    await routeStarts();
    const e = narrow(await rejection(start(req)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(['candidates', 'channels']);
  });

  it('FR-018: a rejected candidate value never appears in the error', async () => {
    await routeStarts();
    const planted = `19${String(randomInt(1e9)).padStart(10, '0')}${'9'.repeat(30)}`;
    const e = narrow(await rejection(start({ channels: ['Kivra'], candidates: [planted] })), 'request_invalid');
    expect(e.fields).toEqual(['candidates']);
    expect(`${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`).not.toContain(planted);
  });
});

describe('extended lookup request (FR-018, Story 5 #4)', () => {
  const RECIPIENTS: [string, Record<string, unknown>][] = [
    ['kivraRecipient', { ssn: cand(1) }],
    ['billoRecipient', { ssn: cand(1) }],
    ['einvoiceB2CRecipient', { ssn: cand(1), firstName: 'Testa', lastName: 'Exempel', emailAddress: 'recipient@example.com' }],
    ['einvoiceB2BRecipient', { lookupId: '0000000000', format: 'INVOICE', iso6523Code: '0007' }],
  ];
  const PASS: [string, (r: Extended) => void][] = [
    ...RECIPIENTS.map(([key, value]): [string, (r: Extended) => void] => [`a candidate with only ${key}`, (r) => (r.candidates = [{ referenceId: 'ref-1', [key]: value }])]),
    ['a candidate with two recipients', (r) => (r.candidates = [{ ...kivra('ref-1'), billoRecipient: { ssn: cand(2) } }])],
    ['1000 candidates', (r) => (r.candidates = Array.from({ length: 1000 }, (_, i) => kivra(`ref-${i}`)))],
    ['a 100-character reference id', (r) => (r.candidates = [kivra('r'.repeat(100))])],
    ['a 1-character reference id', (r) => (r.candidates = [kivra('r')])],
  ];
  const FAIL: [string, (r: Extended) => void][] = [
    ['missing', (r) => delete r.candidates],
    ['empty (no candidates)', (r) => (r.candidates = [])],
    ['1001 entries', (r) => (r.candidates = Array.from({ length: 1001 }, (_, i) => kivra(`ref-${i}`)))],
    ['not an array', (r) => (r.candidates = kivra('ref-1'))],
    ['a non-object candidate', (r) => (r.candidates = [kivra('ref-1'), 'ref-2'])],
    ['a candidate without a reference id', (r) => (r.candidates = [{ kivraRecipient: { ssn: cand(1) } }])],
    ['an empty reference id', (r) => (r.candidates = [kivra('')])],
    ['a 101-character reference id', (r) => (r.candidates = [kivra('r'.repeat(101))])],
    ['a duplicate reference id', (r) => (r.candidates = [kivra('ref-1'), kivra('ref-2'), kivra('ref-1')])],
    ['a candidate without any recipient data', (r) => (r.candidates = [kivra('ref-1'), { referenceId: 'ref-2' }])],
    ['a candidate with an unknown recipient key', (r) => (r.candidates = [{ ...kivra('ref-1'), postalRecipient: { ssn: cand(1) } }])],
    ['a null recipient', (r) => (r.candidates = [{ referenceId: 'ref-1', kivraRecipient: null }])],
    ['a string recipient', (r) => (r.candidates = [{ referenceId: 'ref-1', kivraRecipient: 'x' }])],
    ['a candidate whose only recipient key is undefined', (r) => (r.candidates = [{ referenceId: 'ref-1', kivraRecipient: undefined }])],
  ];

  it.each(PASS)('FR-018: %s passes and is sent', async (_label, edit) => {
    await routeStarts();
    await expect(startExtended(edited(extended, edit))).resolves.toHaveProperty('correlationId');
    expect(server.apiRequests()).toHaveLength(1);
  });

  it.each(FAIL)('Story 5 #4, FR-018: candidates %s -> request_invalid naming only candidates, nothing sent', async (_label, edit) => {
    await routeStarts();
    const e = narrow(await rejection(startExtended(edited(extended, edit))), 'request_invalid');
    expect(e.fields).toEqual(['candidates']);
    expect(e.operation).toBe('lookup.startExtended');
    expect(server.requests).toHaveLength(0);
  });

  it.each([null, 42, []])('FR-018: a non-object request (%j) -> request_invalid naming candidates', async (req) => {
    await routeStarts();
    const e = narrow(await rejection(startExtended(req)), 'request_invalid');
    expect(e.fields).toEqual(['candidates']);
  });

  it('Story 5 #4: recipient data of a rejected candidate never appears in the error', async () => {
    await routeStarts();
    const ssn = `19${String(randomInt(1e9)).padStart(10, '0')}`;
    const e = narrow(await rejection(startExtended({ candidates: [{ referenceId: '', kivraRecipient: { ssn } }] })), 'request_invalid');
    expect(`${e.message} ${JSON.stringify(e)} ${inspect(e, { depth: 10 })}`).not.toContain(ssn);
  });
});

describe('lookup result id (Story 5 #8, D-LOOKUP-ID-FORMAT)', () => {
  const READS = [
    ['read', 'lookup', 'lookup.read'],
    ['readExtended', 'extendedlookup', 'lookup.readExtended'],
  ] as const;
  const BAD: [string, unknown][] = [
    ['not a UUID', 'lookup-0001'],
    ['empty', ''],
    ['a UUID with trailing text', `${randomUUID()}x`],
    ['a UUID with leading text', `x${randomUUID()}`],
    ['a UUID followed by a path', `${randomUUID()}/../x`],
    ['not a string', 42],
  ];

  describe.each(READS)('%s', (op, segment, operation) => {
    it.each(BAD)(`Story 5 #8, D-LOOKUP-ID-FORMAT: an id that is %s -> request_invalid naming correlationId, nothing sent`, async (_label, id) => {
      server = await startServer(pki);
      const e = narrow(await rejection(client().lookup[op](id as string)), 'request_invalid');
      expect(e.fields).toEqual(['correlationId']);
      expect(e.operation).toBe(operation);
      expect(server.requests).toHaveLength(0);
    });

    it.each([
      ['lowercase', randomUUID()],
      ['uppercase', randomUUID().toUpperCase()],
    ])('Story 5 #8, D-LOOKUP-ID-FORMAT: a %s UUID is accepted and read from its own path', async (_label, id) => {
      server = await startServer(pki);
      server.route(`GET ${LOOKUP}/${segment}/${id}`, (_q, res) => json(res, 404, { message: 'not found' }));
      await client().lookup[op](id).catch(() => undefined);
      expect(server.apiRequests().map((r) => r.url)).toEqual([`${LOOKUP}/${segment}/${id}`]);
    });
  });
});
