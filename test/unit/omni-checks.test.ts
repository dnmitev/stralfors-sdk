// Automatic request checks run before validate and send (FR-008, SC-002, Story 2 #1-#2).
// Every automatic drift entry has at least one passing and one failing case in CASES below.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { checkSendRequest } from '../../src/omni/checks.ts';
import type { Invoice, Letter } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';

type Req = { actionId?: unknown; consignmentId?: unknown; document: { documentHeader?: Record<string, unknown>; invoice?: Record<string, unknown>; letter?: Record<string, unknown> } };
type Edit = (r: Req) => void;

const OP = 'omni.invoices.validate';
const valid = (): Req => ({
  actionId: randomUUID(),
  consignmentId: 'cons-00000001',
  document: { documentHeader: { timeStamp: '2026-01-01T00:00:00Z' }, invoice: { issueDate: '2026-01-31' } },
});
const header = (r: Req) => r.document.documentHeader!;
const invoice = (r: Req) => r.document.invoice!;
const edited = (edit: Edit) => {
  const r = valid();
  edit(r);
  return r;
};
const thrown = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
};

/** Per check: the field it names, edits that must pass and edits that must fail. */
const CASES: Record<string, { field: string; pass: [string, Edit][]; fail: [string, Edit][] }> = {
  'D-OMNI-MISSING-ACTION-ID': {
    field: 'actionId',
    pass: [
      ['a lowercase UUID', (r) => (r.actionId = randomUUID())],
      ['an uppercase UUID', (r) => (r.actionId = randomUUID().toUpperCase())],
    ],
    fail: [
      ['missing', (r) => delete r.actionId],
      ['empty', (r) => (r.actionId = '')],
      ['not a UUID', (r) => (r.actionId = 'agreement-0001')],
      ['a UUID with extra text', (r) => (r.actionId = `${randomUUID()}x`)],
      ['not a string', (r) => (r.actionId = 42)],
      ['an array holding a valid UUID', (r) => (r.actionId = [randomUUID()])],
    ],
  },
  'FR-008 consignmentId': {
    field: 'consignmentId',
    pass: [
      ['10 characters', (r) => (r.consignmentId = 'c'.repeat(10))],
      ['50 characters', (r) => (r.consignmentId = 'c'.repeat(50))],
    ],
    fail: [
      ['missing', (r) => delete r.consignmentId],
      ['9 characters', (r) => (r.consignmentId = 'c'.repeat(9))],
      ['51 characters', (r) => (r.consignmentId = 'c'.repeat(51))],
      ['not a string', (r) => (r.consignmentId = 1234567890123)],
      ['an array holding a valid id', (r) => (r.consignmentId = ['cons-00000001'])],
    ],
  },
  'FR-008 documentHeader': {
    field: 'document.documentHeader',
    pass: [['an empty header object', (r) => (r.document.documentHeader = {})]],
    fail: [['missing', (r) => delete r.document.documentHeader]],
  },
  'FR-008 invoice body': {
    field: 'document.invoice',
    pass: [['an empty body object', (r) => (r.document.invoice = {})]],
    fail: [['missing', (r) => delete r.document.invoice]],
  },
  'D-OMNI-TIMESTAMP': {
    field: 'document.documentHeader.timeStamp',
    pass: [
      ['absent', (r) => delete header(r).timeStamp],
      ['YYYY-MM-DDTHH:mm:ssZ', (r) => (header(r).timeStamp = '2026-12-31T23:59:59Z')],
    ],
    fail: [
      ['with milliseconds', (r) => (header(r).timeStamp = '2026-01-01T00:00:00.000Z')],
      ['with an offset', (r) => (header(r).timeStamp = '2026-01-01T00:00:00+01:00')],
      ['without a zone', (r) => (header(r).timeStamp = '2026-01-01T00:00:00')],
      ['with a lowercase z', (r) => (header(r).timeStamp = '2026-01-01T00:00:00z')],
      ['with a space separator', (r) => (header(r).timeStamp = '2026-01-01 00:00:00Z')],
      ['date only', (r) => (header(r).timeStamp = '2026-01-01')],
      ['not a string', (r) => (header(r).timeStamp = 1_767_225_600)],
      ['an array holding a valid timestamp', (r) => (header(r).timeStamp = ['2026-01-01T00:00:00Z'])],
    ],
  },
  'FR-008 IsoDate issueDate': {
    field: 'document.invoice.issueDate',
    pass: [
      ['absent', (r) => delete invoice(r).issueDate],
      ['explicitly undefined', (r) => (invoice(r).issueDate = undefined)],
      ['YYYY-MM-DD', (r) => (invoice(r).issueDate = '2026-02-28')],
    ],
    fail: [
      ['without zero padding', (r) => (invoice(r).issueDate = '2026-2-28')],
      ['with a time', (r) => (invoice(r).issueDate = '2026-02-28T00:00:00Z')],
      ['in day-first order', (r) => (invoice(r).issueDate = '28.02.2026')],
      ['not a string', (r) => (invoice(r).issueDate = 20260228)],
      ['an array holding a valid date', (r) => (invoice(r).issueDate = ['2026-02-28'])],
    ],
  },
};

/** Drift ids whose entry in docs/drift.md is marked `check: automatic`. */
const automaticDriftIds = () =>
  readFileSync(new URL('../../docs/drift.md', import.meta.url), 'utf8')
    .split(/^## /m)
    .slice(1)
    .filter((s) => /^- check: automatic\s*$/m.test(s))
    .map((s) => s.split('\n')[0]!.trim());

/** The `- tests:` line of a drift entry, or '' when absent. */
const driftTestsLine = (id: string) =>
  readFileSync(new URL('../../docs/drift.md', import.meta.url), 'utf8')
    .split(/^## /m)
    .find((s) => s.split('\n')[0]!.trim() === id)
    ?.match(/^- tests:(.*)$/m)?.[1] ?? '';

/** Automatic drift checks whose passing and failing cases live in their own test file. */
const COVERED_ELSEWHERE: Record<string, string> = {
  'D-LOOKUP-ID-FORMAT': 'test/unit/lookup-checks.test.ts',
  'D-CATALOG-ICD-CODE': 'test/unit/catalog-checks.test.ts',
  'D-CATALOG-ORDER-INVALID': 'test/unit/catalog-checks.test.ts',
  'D-CATALOG-DIRECTORIES-INVALID': 'test/unit/catalog-checks.test.ts',
};

/** Test titles (the string literal passed to `it(...)` or `it.each(...)(...)`) in a repository file. */
const testTitles = (file: string) =>
  [...readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').matchAll(/(?:\bit|\))\(\s*(['`])((?:(?!\1).)*)\1/g)].map((m) => m[2]!);

describe('checkSendRequest (FR-008)', () => {
  it('FR-008: a valid invoice request passes', () => {
    expect(() => checkSendRequest('invoices', valid(), OP)).not.toThrow();
  });

  for (const [id, c] of Object.entries(CASES)) {
    it.each(c.pass)(`${id}: ${c.field} %s passes`, (_label, edit) => {
      expect(() => checkSendRequest('invoices', edited(edit), OP)).not.toThrow();
    });
    it.each(c.fail)(`${id}: ${c.field} %s -> request_invalid naming only ${c.field}`, (_label, edit) => {
      const e = narrow(thrown(() => checkSendRequest('invoices', edited(edit), OP)), 'request_invalid');
      expect(e.fields).toEqual([c.field]);
    });
  }

  it('FR-008: a letter request needs a letter body, not an invoice body', () => {
    const r = edited((x) => delete x.document.invoice);
    r.document.letter = {};
    expect(() => checkSendRequest('letters', r, 'omni.letters.validate')).not.toThrow();
    const e = narrow(thrown(() => checkSendRequest('letters', valid(), 'omni.letters.validate')), 'request_invalid');
    expect(e.fields).toEqual(['document.letter']);
  });

  it('FR-008: a letter header timestamp is checked like an invoice one (D-OMNI-TIMESTAMP)', () => {
    const r = { actionId: randomUUID(), consignmentId: 'cons-00000001', document: { documentHeader: { timeStamp: '2026-01-01T00:00:00.5Z' }, letter: {} } };
    const e = narrow(thrown(() => checkSendRequest('letters', r, 'omni.letters.validate')), 'request_invalid');
    expect(e.fields).toEqual(['document.documentHeader.timeStamp']);
  });

  it.each([
    ['paymentMeans[].paymentDueDate', { paymentMeans: [{ paymentDueDate: 'D' }] }, 'document.invoice.paymentMeans.0.paymentDueDate'],
    ['invoicePeriod.startDate', { invoicePeriod: { startDate: 'D' } }, 'document.invoice.invoicePeriod.startDate'],
    ['taxPointDate', { taxPointDate: 'D' }, 'document.invoice.taxPointDate'],
    ['delivery.actualDeliveryDate', { delivery: { actualDeliveryDate: 'D' } }, 'document.invoice.delivery.actualDeliveryDate'],
    ['invoicePeriod.endDate', { invoicePeriod: { endDate: 'D' } }, 'document.invoice.invoicePeriod.endDate'],
    ['taxExchangeRate.date', { taxExchangeRate: { date: 'D' } }, 'document.invoice.taxExchangeRate.date'],
    ['meterReading.previousMeterReadingDate', { invoiceLine: [{ meter: { meterReading: { previousMeterReadingDate: 'D' } } }] }, 'document.invoice.invoiceLine.0.meter.meterReading.previousMeterReadingDate'],
    ['meterReading.latestMeterReadingDate', { invoiceLine: [{ meter: { meterReading: { latestMeterReadingDate: 'D' } } }] }, 'document.invoice.invoiceLine.0.meter.meterReading.latestMeterReadingDate'],
  ])('FR-008: nested IsoDate %s is checked', (_label, shape, path) => {
    const withDate = (d: string) => edited((x) => Object.assign(invoice(x), JSON.parse(JSON.stringify(shape).replace('"D"', JSON.stringify(d)))));
    expect(() => checkSendRequest('invoices', withDate('2026-03-01'), OP)).not.toThrow();
    const e = narrow(thrown(() => checkSendRequest('invoices', withDate('2026-3-1'), OP)), 'request_invalid');
    expect(e.fields).toEqual([path]);
  });

  it('FR-008: a nested null object in the body passes', () => {
    expect(() => checkSendRequest('invoices', edited((x) => (invoice(x).invoicePeriod = null)), OP)).not.toThrow();
  });

  it('FR-008: a letter IsoDate field is checked', () => {
    const r = { actionId: randomUUID(), consignmentId: 'cons-00000001', document: { documentHeader: {}, letter: { issueDate: '01/02/2026' } } };
    const e = narrow(thrown(() => checkSendRequest('letters', r, 'omni.letters.validate')), 'request_invalid');
    expect(e.fields).toEqual(['document.letter.issueDate']);
  });

  it.each([null, 42, 'request', []])('FR-008: a non-object request (%j) -> request_invalid naming the top-level fields', (req) => {
    const e = narrow(thrown(() => checkSendRequest('invoices', req, OP)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(['actionId', 'consignmentId', 'document.documentHeader', 'document.invoice']);
  });

  it.each([null, 42, []])('FR-008: a non-object document (%j) -> request_invalid naming header and body', (document) => {
    const r = { ...valid(), document };
    const e = narrow(thrown(() => checkSendRequest('invoices', r, OP)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(['document.documentHeader', 'document.invoice']);
  });

  it.each([null, 42, []])('FR-008: a non-object header or body (%j) is named', (part) => {
    const head = narrow(thrown(() => checkSendRequest('invoices', edited((x) => (x.document.documentHeader = part as never)), OP)), 'request_invalid');
    expect(head.fields).toEqual(['document.documentHeader']);
    const body = narrow(thrown(() => checkSendRequest('invoices', edited((x) => (x.document.invoice = part as never)), OP)), 'request_invalid');
    expect(body.fields).toEqual(['document.invoice']);
  });

  it.each([
    ['timestamp with trailing text', (r: Req) => (header(r).timeStamp = '2026-01-01T00:00:00Zx'), 'document.documentHeader.timeStamp'],
    ['timestamp with leading text', (r: Req) => (header(r).timeStamp = 'x2026-01-01T00:00:00Z'), 'document.documentHeader.timeStamp'],
    ['timestamp on a second line', (r: Req) => (header(r).timeStamp = '2026-01-01T00:00:00Z\nx'), 'document.documentHeader.timeStamp'],
    ['date with trailing text', (r: Req) => (invoice(r).issueDate = '2026-01-31x'), 'document.invoice.issueDate'],
    ['date with leading text', (r: Req) => (invoice(r).issueDate = 'x2026-01-31'), 'document.invoice.issueDate'],
    ['actionId with leading text', (r: Req) => (r.actionId = `x${randomUUID()}`), 'actionId'],
  ])('FR-008, D-OMNI-TIMESTAMP: patterns are anchored (%s)', (_label, edit, field) => {
    const e = narrow(thrown(() => checkSendRequest('invoices', edited(edit), OP)), 'request_invalid');
    expect(e.fields).toEqual([field]);
  });

  it('FR-008: several failures are all named in one error', () => {
    const r = edited((x) => {
      x.actionId = 'agreement-0001';
      x.consignmentId = 'short';
      header(x).timeStamp = '2026-01-01T00:00:00+02:00';
    });
    const e = narrow(thrown(() => checkSendRequest('invoices', r, OP)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(['actionId', 'consignmentId', 'document.documentHeader.timeStamp']);
  });

  it('FR-008: the error carries the operation and is not retryable', () => {
    const e = narrow(thrown(() => checkSendRequest('invoices', edited((x) => delete x.actionId), OP)), 'request_invalid');
    expect({ operation: e.operation, retryable: e.retryable }).toEqual({ operation: OP, retryable: false });
  });

  it('FR-008: the error names fields only, never the rejected values', () => {
    const badId = `agreement-${randomUUID()}`;
    const badCons = `c-${randomUUID().slice(0, 4)}`;
    const r = edited((x) => {
      x.actionId = badId;
      x.consignmentId = badCons;
      header(x).timeStamp = '2026-01-01T00:00:00.123Z';
    });
    const e = thrown(() => checkSendRequest('invoices', r, OP)) as Error;
    for (const text of [e.message, JSON.stringify(e), inspect(e, { depth: 5 }), JSON.stringify(Object.values(e))]) {
      expect(text).not.toContain(badId);
      expect(text).not.toContain(badCons);
      expect(text).not.toContain('00.123Z');
    }
  });
});

/** An automatic id is covered by CASES here, or by its own file listed on the drift entry with a refusing and an accepting test. */
const driftCovered = (id: string) => {
  if (CASES[id]?.pass.length && CASES[id]?.fail.length) return true;
  const file = COVERED_ELSEWHERE[id];
  if (file === undefined || !driftTestsLine(id).includes(file)) return false;
  const titles = testTitles(file).filter((t) => t.includes(id));
  return titles.some((t) => t.includes('request_invalid')) && titles.some((t) => t.includes('accepted') || t.includes('passes'));
};

describe('SC-002: automatic drift checks are covered', () => {
  it('SC-002: the drift record marks the actionId and timestamp checks automatic (D-OMNI-MISSING-ACTION-ID, D-OMNI-TIMESTAMP)', () => {
    expect(automaticDriftIds()).toEqual(expect.arrayContaining(['D-OMNI-MISSING-ACTION-ID', 'D-OMNI-TIMESTAMP', 'D-LOOKUP-ID-FORMAT']));
  });

  it('SC-002: every `check: automatic` drift entry has a passing and a failing case', () => {
    expect(automaticDriftIds().filter((id) => !driftCovered(id))).toEqual([]);
  });

  it('SC-002: every drift id with cases here or covered elsewhere is marked `check: automatic`', () => {
    const automatic = new Set(automaticDriftIds());
    const named = [...Object.keys(CASES).filter((k) => k.startsWith('D-')), ...Object.keys(COVERED_ELSEWHERE)];
    expect(named.filter((id) => !automatic.has(id))).toEqual([]);
  });
});

// ADR 0030: the date check finds fields by key name. IsoDate is a plain `string` alias, so the
// compiler cannot list IsoDate paths; the guard below scans the type source for `key?: IsoDate`
// and requires every such key in BAD_DATE_PATHS, whose documents are typed against the public types.
const BAD = 'not-a-date';
const BAD_INVOICE: Invoice = {
  issueDate: BAD,
  taxPointDate: BAD,
  invoicePeriod: { startDate: BAD, endDate: BAD },
  delivery: { actualDeliveryDate: BAD },
  paymentMeans: [{ paymentDueDate: BAD }],
  taxExchangeRate: { date: BAD },
  invoiceLine: [
    {
      invoicePeriod: { startDate: BAD, endDate: BAD },
      deliveryPeriod: { startDate: BAD, endDate: BAD },
      delivery: { actualDeliveryDate: BAD },
      meter: { meterReading: { previousMeterReadingDate: BAD, latestMeterReadingDate: BAD } },
      consumptionPoint: [{ utilityMeter: { meterReading: { previousMeterReadingDate: BAD, latestMeterReadingDate: BAD } } }],
    },
  ],
};
const BAD_LETTER: Letter = { issueDate: BAD };
const BAD_DATE_PATHS = {
  invoices: [
    'issueDate', 'taxPointDate', 'invoicePeriod.startDate', 'invoicePeriod.endDate', 'delivery.actualDeliveryDate',
    'paymentMeans.0.paymentDueDate', 'taxExchangeRate.date',
    'invoiceLine.0.invoicePeriod.startDate', 'invoiceLine.0.invoicePeriod.endDate',
    'invoiceLine.0.deliveryPeriod.startDate', 'invoiceLine.0.deliveryPeriod.endDate',
    'invoiceLine.0.delivery.actualDeliveryDate',
    'invoiceLine.0.meter.meterReading.previousMeterReadingDate', 'invoiceLine.0.meter.meterReading.latestMeterReadingDate',
    'invoiceLine.0.consumptionPoint.0.utilityMeter.meterReading.previousMeterReadingDate',
    'invoiceLine.0.consumptionPoint.0.utilityMeter.meterReading.latestMeterReadingDate',
  ].map((p) => `document.invoice.${p}`),
  letters: ['document.letter.issueDate'],
};

describe('FR-008: every IsoDate field is checked (ADR 0030)', () => {
  it('FR-008: every key typed IsoDate in the public types has a bad-date path below', () => {
    const src = readFileSync(new URL('../../src/types/omni.ts', import.meta.url), 'utf8');
    const keys = new Set([...src.matchAll(/(\w+)\??:\s*IsoDate\b/g)].map((m) => m[1]!));
    expect(keys.size).toBeGreaterThan(0);
    const covered = new Set([...BAD_DATE_PATHS.invoices, ...BAD_DATE_PATHS.letters].map((p) => p.split('.').at(-1)!));
    expect([...keys].filter((k) => !covered.has(k))).toEqual([]);
  });

  it.each([
    ['invoices', { documentHeader: {}, invoice: BAD_INVOICE }],
    ['letters', { documentHeader: {}, letter: BAD_LETTER }],
  ] as const)('FR-008: a %s document with every IsoDate field malformed names each path', (type, document) => {
    const r = { actionId: randomUUID(), consignmentId: 'cons-00000001', document };
    const e = narrow(thrown(() => checkSendRequest(type, r, `omni.${type}.validate`)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(BAD_DATE_PATHS[type].toSorted());
  });
});
