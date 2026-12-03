// Offline check details: pattern safety screens, time budget, value checks and finding shape
// (FR-013, FR-014, Story 4 #3; D-RULES-DOTNET-PATTERNS, D-RULES-DECIMAL-BOUNDS).
// The check keeps a module-level pattern cache, so every pattern that is meant to overrun the
// time budget is unique to its test.
import { describe, expect, it } from 'vitest';
import { localCheck, parseRules } from '../../src/helpers.ts';
import { DECIMAL_LIMIT, TODAY, rawRule, rulesResponse, type RawRule } from '../helpers/fixtures/rules.ts';

const rules = (...r: RawRule[]) => parseRules(rulesResponse(r));
const onNote = (criteria: string[]) => rules(rawRule('9900', 'Document.Invoice.Note', criteria));
const noteCheck = (criteria: string[], note: unknown, today: Date = TODAY) => localCheck({ documentHeader: {}, invoice: { note } }, onNote(criteria), today);
const pattern = (p: string, note: unknown) => noteCheck([`ExpectedPattern: ${p}`], note);
const listCheck = (criteria: string[], values: unknown[], parameter = 'Document.Invoice.PaymentMeans[].PaymentId') =>
  localCheck({ invoice: { paymentMeans: values.map((paymentId) => ({ paymentId })) } }, rules(rawRule('9901', parameter, criteria)), TODAY);

const min = (bound: string, v: unknown) => noteCheck([`MinValue: ${bound}`], v);
const max = (bound: string, v: unknown) => noteCheck([`MaxValue: ${bound}`], v);
const countCheck = (n: number) => localCheck({ invoice: { invoiceLine: Array.from({ length: n }, (_, i) => ({ id: i })) } }, rules(rawRule('9920', 'Document.Invoice.InvoiceLine', ['MaxCount: Maximum number of lines is 3.'])), TODAY);
const exclusiveCheck = (invoice: object) => localCheck({ invoice }, rules(rawRule('9930', 'Document.Invoice.Note', ['CanNotBeCombinedWith: BuyerReference'])), TODAY);
const tree = (operator: string) =>
  rules(rawRule('9940', 'Document.Invoice.AccountingCustomerParty', ['Optional'], {
    dependencyOperator: operator,
    dependencies: [rawRule('9941', 'Document.Invoice.AccountingCustomerParty.EndpointId', ['Required']), rawRule('9942', 'Document.Invoice.AccountingCustomerParty.Contact', ['Required'])],
  }));

describe('pattern screens: nested quantifiers and deep groups -> no finding (FR-014)', () => {
  it.each([
    '^(a+)+$',
    '^(a*)*$',
    '^(a+b)+$',
    '^(a+b)*$',
    '^(a*b)+$',
    '^(a|b)+$',
    '^(a{1,2}b)+$',
    '^(a+){2,}$',
    '^(a+){1,5}$',
    '^(a+){10,}$',
    '^(a+){1,10}$',
    '^(a+b){2,}$',
    '^((a+)b)+$',
    '^[a](b+c)+$',
    '^((((((a))))))$',
  ])('Story 4 #3, D-RULES-DOTNET-PATTERNS: %s with a failing value -> no finding', (p) => {
    expect(pattern(p, 'x')).toEqual([]);
  });
});

describe('pattern screens: safe shapes are still enforced (FR-013)', () => {
  it.each([
    '^(ab)+$',
    '^(a+)b$',
    '^(a+){2}$',
    '^(a+){2}b{1,3}$',
    '^(a{2}b)+$',
    '^((ab)c)+$',
    '^(((((a)))))$',
    '^\\(a+\\)+$',
    '^[(a+)+]+$',
    '^[\\]a]+$',
    '^a+b+$',
  ])('FR-013: %s with a failing value -> one finding', (p) => {
    expect(pattern(p, 'x')).toHaveLength(1);
  });
});

describe('pattern screens: .NET-only syntax and dialect differences -> no finding (FR-014)', () => {
  it.each([
    ['\\A[0-9]+$', '123'],
    ['^[0-9]+\\Z', '123'],
    ['^[0-9]+\\z', '123'],
    ['\\G[0-9]+', '123'],
    ['^\\p{L}+$', 'abc'],
    ['^\\P{L}+$', '123'],
    ['^[a-z-[aeiou]]+$', 'bcd'],
    ['(?i)^[a-z]+$', 'ABC'],
    ['^(?>a+)$', 'aaa'],
    ['^(?#comment)a$', 'a'],
  ])('D-RULES-DOTNET-PATTERNS: %s with %s -> no finding', (p, value) => {
    expect(pattern(p, value)).toEqual([]);
  });

  it.each([
    ['^\\w+', 'Åsa'],
    ['^\\d', '٣'],
    ['^\\s', 'Åx'],
    ['^x.y$', 'xÅÅy'],
    ['^abc$', 'abc\n'],
  ])('D-RULES-DOTNET-PATTERNS: Unicode-sensitive %j with a non-ASCII value %j -> no finding', (p, value) => {
    expect(pattern(p, value)).toEqual([]);
  });

  it.each([
    ['^\\W', 'x'],
    ['^\\D', '9'],
    ['^\\S', ' '],
  ])('FR-013: shorthand class %j with a printable ASCII value %j -> finding', (p, value) => {
    expect(pattern(p, value)).toHaveLength(1);
  });

  it('FR-013: a non-ASCII value against a pattern without shorthand classes, "." or "$" is checked', () => {
    expect(pattern('^[a-z]+', 'Åsa')).toHaveLength(1);
  });

  it('FR-013: an escaped backslash before w is a literal, not a shorthand class', () => {
    expect(pattern('^\\\\w', 'Åx')).toHaveLength(1);
  });
});

describe('pattern and value length limits (FR-014)', () => {
  it('FR-013: a 500-character pattern is enforced', () => {
    expect(pattern(`^${'a'.repeat(498)}$`, 'b')).toHaveLength(1);
  });

  it('FR-014: a 501-character pattern -> no finding', () => {
    expect(pattern(`^${'c'.repeat(499)}$`, 'b')).toEqual([]);
  });

  it('FR-013: a 500-character value is checked', () => {
    expect(pattern('^a+$', 'b'.repeat(500))).toHaveLength(1);
  });

  it('FR-014: a value over 500 characters -> no finding', () => {
    expect(pattern('^a+$', 'b'.repeat(501))).toEqual([]);
  });

  it('FR-013: a non-string value is not matched against a pattern', () => {
    expect(pattern('^[a-z]+$', 5)).toEqual([]);
  });
});

describe('time budget (FR-014)', () => {
  const slow = 'a'.repeat(300);

  it('FR-014: once a pattern overruns, later values in the same call are not matched with it', () => {
    const findings = listCheck(['ExpectedPattern: ^a*a*a*a*b1$'], [slow, 'c']);
    expect(findings).toEqual([]);
  });

  it('FR-014: an overrun pattern stays skipped in later calls, even after other patterns are compiled', () => {
    expect(pattern('^a*a*a*a*b2$', slow)).toEqual([]);
    expect(pattern('^[a-z]{2}q$', 'c')).toHaveLength(1);
    expect(pattern('^a*a*a*a*b2$', 'c')).toEqual([]);
  });

  it('FR-014: at most 500 timed matches per call; later values -> no finding', () => {
    expect(listCheck(['ExpectedPattern: ^[0-9]{4}$'], [...Array.from({ length: 500 }, () => '1234'), 'x'])).toEqual([]);
  });

  it('FR-014: the timed-match allowance resets on every call', () => {
    listCheck(['ExpectedPattern: ^[0-9]{5}$'], Array.from({ length: 500 }, () => '12345'));
    expect(listCheck(['ExpectedPattern: ^[0-9]{5}$'], ['x'])).toHaveLength(1);
  });

  it('FR-014: patterns that are skipped do not use up the timed-match allowance', () => {
    const document = { invoice: { note: 'x', paymentMeans: Array.from({ length: 500 }, () => ({ paymentId: 'x' })) } };
    const findings = localCheck(document, rules(
      rawRule('9910', 'Document.Invoice.PaymentMeans[].PaymentId', ['ExpectedPattern: (?i)^[0-9]+$']),
      rawRule('9911', 'Document.Invoice.Note', ['ExpectedPattern: ^[0-9]+$']),
    ), TODAY);
    expect(findings.map((f) => f.ruleId)).toEqual(['9911']);
  });
});

describe('decimal (FR-013)', () => {
  it.each(['12', '-1.5', '+3', '.55', '1.', '1e5', '1e15', '1e+5', '1.5E-3', '12.5', '0'])('FR-013: %s is a decimal -> no finding', (v) => {
    expect(noteCheck(['DecimalExpected'], v)).toEqual([]);
  });

  it.each(['x1', '1x', 'abc', '1,5', '1e', '--1'])('FR-013: %j is not a decimal -> finding', (v) => {
    expect(noteCheck(['DecimalExpected'], v)).toHaveLength(1);
  });

  it('FR-013: a JSON number is a decimal -> no finding', () => {
    expect(noteCheck(['DecimalExpected'], 12.5)).toEqual([]);
  });
});

describe('numeric (FR-013)', () => {
  it.each([['123'], [0], [5], [Number.POSITIVE_INFINITY], [true]])('FR-013: %j -> no finding', (v) => {
    expect(noteCheck(['NumericExpected'], v)).toEqual([]);
  });

  it.each([['12A'], ['-1'], [5.5], [-1]])('FR-013: %j -> finding', (v) => {
    expect(noteCheck(['NumericExpected'], v)).toHaveLength(1);
  });
});

describe('min and max values (FR-013)', () => {
  it.each([
    ['10', 10], ['10', '10.0'], ['0', '-0'], ['-10', -3], ['0', 0.5], ['10', 'abc'], ['10', ' 5'], ['10', [5]], ['10', true],
  ] as const)('FR-013: min %s, value %j -> no finding', (bound, v) => {
    expect(min(bound, v)).toEqual([]);
  });

  it.each([
    ['10', 9], ['10', '9.99'], ['0', -5], ['0', '-0.5'], ['-3', -5], ['-3', '-15'], ['10', '005'], ['100', '0099'],
  ] as const)('FR-013: min %s, value %j -> finding', (bound, v) => {
    expect(min(bound, v)).toHaveLength(1);
  });

  it.each([
    ['10', 10], ['10', 9], ['10', 5], ['13', 12], ['3', 2], ['1.5', '1.500'], ['1.4', '1.05'], ['5.2', '005.1'], ['10', 'abc'], ['10', '15x'], ['-3', -5],
  ] as const)('FR-013: max %s, value %j -> no finding', (bound, v) => {
    expect(max(bound, v)).toEqual([]);
  });

  it.each([
    ['10', 11], ['13', 14], ['99', 100], ['10', '15'], ['10', '10.5'], ['10', '10.55'], ['1.5', '1.51'], ['-5', -3],
  ] as const)('FR-013: max %s, value %j -> finding', (bound, v) => {
    expect(max(bound, v)).toHaveLength(1);
  });

  it('D-RULES-DECIMAL-BOUNDS: a value beyond the full-range bound -> no finding (the bound carries no hint)', () => {
    expect(min(`-${DECIMAL_LIMIT}`, `-${DECIMAL_LIMIT}1`)).toEqual([]);
  });
});

describe('max count, unique, required, valid items (FR-013)', () => {
  it('FR-013: as many items as the max count -> no finding; one more -> finding', () => {
    expect(countCheck(3)).toEqual([]);
    expect(countCheck(4)).toHaveLength(1);
  });

  it.each([[['a', 'b', 'a']], [[null, null]], [[1, 2, 1]]])('FR-013: unique with repeated scalars %j -> finding', (v) => {
    expect(noteCheck(['UniqueValueExpected'], v)).toHaveLength(1);
  });

  it.each([[['a', 'b']], [[1, '1']], [[{}, {}]], [['a', {}, 'a']], ['a']])('FR-013: unique with %j -> no finding', (v) => {
    expect(noteCheck(['UniqueValueExpected'], v)).toEqual([]);
  });

  it.each([[''], [[]], [null]])('FR-013: required with %j -> finding', (v) => {
    expect(noteCheck(['Required'], v)).toHaveLength(1);
  });

  it.each([[0], [false], ['x']])('FR-013: required with %j -> no finding', (v) => {
    expect(noteCheck(['Required'], v)).toEqual([]);
  });

  it.each([['999', 1], [999, 1], ['print', 0], ['PRINT', 0], [true, 0], [{ v: 1 }, 0]] as const)('FR-013: valid items Print, 380 with %j -> %i findings (case-insensitive)', (v, n) => {
    expect(noteCheck(['ValidItems: Print, 380'], v)).toHaveLength(n);
  });

  it('FR-013: valid templates are enforced', () => {
    expect(localCheck({ documentHeader: { templateParameter: { standardId: 7 } } }, rules(rawRule('9921', 'Document.DocumentHeader.TemplateParameter.StandardId', ['ValidTemplates: 0, 2, 3'])), TODAY)).toHaveLength(1);
  });
});

describe('cannot be combined with (FR-013)', () => {
  it('FR-013: both fields set -> finding', () => {
    expect(exclusiveCheck({ note: 'x', buyerReference: 'y' })).toHaveLength(1);
  });

  it.each([[{ note: 'x' }], [{ buyerReference: 'y' }], [{ note: 'x', buyerReference: null }], [{ note: null, buyerReference: 'y' }]])('FR-013: %j -> no finding', (invoice) => {
    expect(exclusiveCheck(invoice)).toEqual([]);
  });
});

describe('date not in the past (FR-013; one day of margin for the server time zone)', () => {
  it.each(['2026-05-30', '2026-05-30T10:00:00Z', '2026-05-29T23:30:00-05:00'])('FR-013: %s -> finding', (v) => {
    expect(noteCheck(['DateNotInPastExpected'], v)).toHaveLength(1);
  });

  it.each(['2026-05-31', '2026-06-01', '2026-05-31T00:00:00Z', '2026-05-30T23:30:00-05:00', 'x2026-05-30', '2026-05-30 10:00', '2026-13-01', 'yesterday'])('FR-013: %s -> no finding', (v) => {
    expect(noteCheck(['DateNotInPastExpected'], v)).toEqual([]);
  });

  it('FR-041 part b: an invalid today -> no date finding, no throw', () => {
    expect(noteCheck(['DateNotInPastExpected'], '2000-01-01', new Date(Number.NaN))).toEqual([]);
  });
});

describe('required exemptions (FR-014)', () => {
  const party = { accountingCustomerParty: { contact: { name: 'x' } } };

  it('FR-014: a missing child of an AnyRequired parent -> no finding', () => {
    expect(localCheck({ invoice: party }, tree('AnyRequired'), TODAY)).toEqual([]);
  });

  it('FR-013: a missing child of an AllRequired parent -> finding', () => {
    expect(localCheck({ invoice: party }, tree('AllRequired'), TODAY).map((f) => f.ruleId)).toEqual(['9941']);
  });

  it('FR-014: required with an optional-when condition on the same rule -> no finding', () => {
    expect(localCheck({ invoice: {} }, onNote(['Required', 'OptionalWhen: Document.Invoice.InvoiceTypeCode = 380']), TODAY)).toEqual([]);
  });

  it('FR-014: required on a path another rule makes optional-when -> no finding', () => {
    const r = rules(rawRule('9950', 'Document.Invoice.Note', ['Required']), rawRule('9951', 'Document.Invoice.Note', ['OptionalWhen: Document.Invoice.InvoiceTypeCode = 380']));
    expect(localCheck({ invoice: {} }, r, TODAY)).toEqual([]);
  });
});

describe('document walk and finding shape (FR-013)', () => {
  const required = rules(rawRule('9960', 'Document.Invoice.Id', ['Required']));

  it.each([['text'], [['x']], [null], [7]])('FR-041 part b: document %j -> no findings', (document) => {
    expect(localCheck(document, required, TODAY)).toEqual([]);
  });

  it('FR-041 part b: rules that are not a list -> no findings', () => {
    expect(localCheck({ invoice: {} }, null as never, TODAY)).toEqual([]);
  });

  it.each([[['x']], ['text'], [5]])('FR-014: a parent that is not an object (%j) is not walked', (invoice) => {
    expect(localCheck({ invoice }, required, TODAY)).toEqual([]);
  });

  it('FR-014: list items that are not objects are not walked', () => {
    expect(localCheck({ invoice: { paymentMeans: ['x', 1] } }, rules(rawRule('9961', 'Document.Invoice.PaymentMeans[].PaymentId', ['Required'])), TODAY)).toEqual([]);
  });

  it('FR-014: a rule on the document root itself is skipped', () => {
    expect(localCheck({}, rules(rawRule('9962', 'Document', ['Required'])), TODAY)).toEqual([]);
  });

  it('FR-013: a finding carries rule id, tag, JSON path, the criterion text and a message', () => {
    const r = rules(rawRule('9963', 'Document.Invoice.Note', ['NumericExpected'], { tag: 'Template0' }));
    expect(localCheck({ invoice: { note: 'x' } }, r, TODAY)).toEqual([
      { ruleId: '9963', tag: 'Template0', path: 'document.invoice.note', criteria: ['NumericExpected'], message: expect.stringContaining('document.invoice.note') },
    ]);
  });

  it('FR-013: a finding of an untagged rule has no tag', () => {
    expect(noteCheck(['NumericExpected'], 'x')[0]).not.toHaveProperty('tag');
  });

  it('FR-013, D-RULES-EXPECTED-PATTERN: a rule-level pattern finding carries the pattern as its criterion', () => {
    const r = rules(rawRule('9964', 'Document.Invoice.Note', null, { expectedPattern: '^[0-9]+$' }));
    expect(localCheck({ invoice: { note: 'x' } }, r, TODAY)[0]?.criteria).toEqual(['ExpectedPattern: ^[0-9]+$']);
  });

  it('FR-013: the same criterion twice on one rule -> one finding', () => {
    expect(noteCheck(['NumericExpected', 'NumericExpected'], 'x')).toHaveLength(1);
  });

  it('FR-013: findings are sorted by path, then rule id', () => {
    const r = rules(
      rawRule('9972', 'Document.Invoice.Note', ['NumericExpected']),
      rawRule('9971', 'Document.Invoice.Note', ['NumericExpected']),
      rawRule('9970', 'Document.Invoice.Id', ['NumericExpected']),
    );
    expect(localCheck({ invoice: { id: 'x', note: 'x' } }, r, TODAY).map((f) => [f.path, f.ruleId])).toEqual([
      ['document.invoice.id', '9970'],
      ['document.invoice.note', '9971'],
      ['document.invoice.note', '9972'],
    ]);
  });

  it('FR-013: at most 200 findings per call', () => {
    expect(listCheck(['NumericExpected'], Array.from({ length: 250 }, () => 'x'))).toHaveLength(200);
  });
});
