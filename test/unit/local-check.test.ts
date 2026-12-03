// Offline check against parsed rules: certain findings only, never a false rejection
// (Story 4 #3, #7; FR-013, FR-014; SC-003).
import { describe, expect, it } from 'vitest';
import { localCheck, parseRules } from '../../src/helpers.ts';
import { ACCEPTED_DOCUMENTS } from '../helpers/fixtures/accepted-documents.ts';
import { SLOW_PATTERN, TODAY, UNKNOWN_CRITERION, UNSAFE_PATTERNS, corpusRules, rawRule, rulesResponse, type RawRule } from '../helpers/fixtures/rules.ts';

const check = (document: unknown, rules: RawRule[]) => localCheck(document, parseRules(rulesResponse(rules)), TODAY);
const withNote = (note: string) => ({ documentHeader: {}, invoice: { note } });

describe('certain findings', () => {
  it('Story 4 independent test, FR-013: planted violations -> exactly those findings, with rule id, path and message', () => {
    const document = {
      documentHeader: { channelPriority: ['Print', 'Kivra', 'SMS'] },
      invoice: {
        issueDate: '01/02/2026',
        invoiceTypeCode: '999',
        paymentMeans: [
          { paymentId: '1234', paymentDueDate: '2026-06-30' },
          { paymentId: '12A4', paymentDueDate: '2026-05-01' },
        ],
        legalMonetaryTotal: { payableAmount: { value: -5 } },
      },
    };
    const findings = check(document, [
      rawRule('9701', 'Document.Invoice.Id', ['Required']),
      rawRule('9702', 'Document.Invoice.IssueDate', ['ExpectedPattern: ^\\d{4}-\\d{2}-\\d{2}$']),
      rawRule('9703', 'Document.Invoice.InvoiceTypeCode', ['ValidItems: 380, 381']),
      rawRule('9704', 'Document.Invoice.PaymentMeans[].PaymentId', ['NumericExpected']),
      rawRule('9705', 'Document.Invoice.PaymentMeans[].PaymentDueDate', ['DateNotInPastExpected']),
      rawRule('9706', 'Document.Invoice.LegalMonetaryTotal.PayableAmount.Value', ['MinValue: 0']),
      rawRule('9707', 'Document.DocumentHeader.ChannelPriority', ['MaxCount: Maximum number of items is 2.']),
    ]);
    expect(findings.map((f) => [f.ruleId, f.path]).toSorted()).toEqual([
      ['9701', 'document.invoice.id'],
      ['9702', 'document.invoice.issueDate'],
      ['9703', 'document.invoice.invoiceTypeCode'],
      ['9704', 'document.invoice.paymentMeans[1].paymentId'],
      ['9705', 'document.invoice.paymentMeans[1].paymentDueDate'],
      ['9706', 'document.invoice.legalMonetaryTotal.payableAmount.value'],
      ['9707', 'document.documentHeader.channelPriority'],
    ]);
    expect(findings.every((f) => typeof f.message === 'string' && f.message.length > 0)).toBe(true);
  });

  it('FR-013: the message is a fixed template and never echoes the document value', () => {
    const [finding] = check(withNote('SECRET-VALUE-0001'), [rawRule('9710', 'Document.Invoice.Note', ['ExpectedPattern: ^[0-9]+$'])]);
    expect(finding?.message).toBeTypeOf('string');
    expect(finding?.message).not.toContain('SECRET-VALUE-0001');
  });
});

describe('no finding where the check is not certain (FR-014)', () => {
  it('Story 4 #3, D-RULES-UNKNOWN-KINDS: an unknown criterion kind -> no finding', () => {
    expect(check({ documentHeader: {}, invoice: {} }, [rawRule('9720', 'Document.Invoice.Note', [UNKNOWN_CRITERION])])).toEqual([]);
  });

  it.each(Object.entries(UNSAFE_PATTERNS))('Story 4 #3, D-RULES-DOTNET-PATTERNS: %s pattern -> no finding', (_name, { pattern, value }) => {
    expect(check(withNote(value), [rawRule('9721', 'Document.Invoice.Note', [`ExpectedPattern: ${pattern}`])])).toEqual([]);
  });

  it('Story 4 #3: a match that overruns the time budget -> no finding, and the call returns promptly', () => {
    const started = performance.now();
    const findings = check(withNote(SLOW_PATTERN.value), [rawRule('9722', 'Document.Invoice.Note', [`ExpectedPattern: ${SLOW_PATTERN.pattern}`])]);
    expect(findings).toEqual([]);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('Story 4 #7, D-RULES-ARRAY-MARK: the list mark on a single string inside a list item is not enforced', () => {
    const document = { documentHeader: { customData: [{ key: 'ref_1', value: 'alpha' }] }, invoice: { note: 'plain string' } };
    expect(check(document, [
      rawRule('9730', 'Document.DocumentHeader.CustomData[].Key', ['ArrayExpected']),
      rawRule('9731', 'Document.Invoice.Note', ['ArrayExpected']),
    ])).toEqual([]);
  });
});

// Rule path -> document values: `Document` dropped, each segment matched case-insensitively,
// `[]` spreads an array. Kept independent of localCheck so the corpus cannot go vacuous unnoticed.
const valuesAt = (doc: unknown, parameter: string): unknown[] =>
  parameter.split('.').slice(1).reduce<unknown[]>((at, segment) => {
    const name = segment.replace(/\[\]$/, '').toLowerCase();
    return at.flatMap((v) => {
      if (typeof v !== 'object' || v === null) return [];
      const key = Object.keys(v).find((k) => k.toLowerCase() === name);
      const next = key === undefined ? undefined : (v as Record<string, unknown>)[key];
      return segment.endsWith('[]') && Array.isArray(next) ? next : [next];
    });
  }, [doc]).filter((v) => v !== undefined);
const flatten = (rules: readonly RawRule[]): RawRule[] => rules.flatMap((r) => [r, ...flatten(r.dependencies)]);

describe('accepted corpus', () => {
  it.each(ACCEPTED_DOCUMENTS.map((d) => [d.type, d.channel, d] as const))('SC-003: %s on %s -> zero findings', (type, channel, { document }) => {
    expect(localCheck(document, parseRules(corpusRules(type, channel)), TODAY)).toEqual([]);
  });

  it.each(['invoices', 'letters'] as const)('SC-003, D-RULES-PARTY-SEGMENT: every party rule of the %s corpus reaches a present value in an accepted document', (type) => {
    const partyRules = flatten(corpusRules(type).rules).filter((r) => r.parameter.includes('Party.'));
    const docs = ACCEPTED_DOCUMENTS.filter((d) => d.type === type).map((d) => d.document);
    expect(partyRules.length).toBeGreaterThan(0);
    expect(partyRules.filter((r) => !docs.some((d) => valuesAt(d, r.parameter).length > 0)).map((r) => r.id)).toEqual([]);
  });
});
