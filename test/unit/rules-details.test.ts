// Hints per criterion kind, criterion grammar edges and defensive parsing (FR-012, Story 4 #1, #4).
// Hint wording is not fixed by the spec: tests assert the content a hint must carry.
import { describe, expect, it } from 'vitest';
import { hintsFor, parseRules } from '../../src/helpers.ts';
import { CRITERIA, DECIMAL_LIMIT, rawRule, rulesResponse, type KnownKind } from '../helpers/fixtures/rules.ts';

const PATH = 'document.invoice.note';
const one = (criteria: string[], over: Parameters<typeof rawRule>[3] = {}) => parseRules(rulesResponse([rawRule('9500', 'Document.Invoice.Note', criteria, over)]))[0]!;
const kindOf = (raw: string) => one([raw]).criteria.map((c) => c.kind);
const hintOf = (raw: string) => hintsFor(one([raw]));
const parse = (res: unknown) => parseRules(res as never);
const hint = (raw: string) => {
  const hints = hintOf(raw);
  expect(hints).toHaveLength(1);
  return hints[0]!;
};

describe('one hint per criterion kind (FR-012)', () => {
  const kinds = Object.entries(CRITERIA) as [KnownKind, string][];

  it.each(kinds.filter(([k]) => k !== 'validation_criteria'))('FR-012: %s hint names the JSON path', (_kind, raw) => {
    expect(hint(raw)).toContain(PATH);
  });

  it('FR-012: every known kind has its own hint text', () => {
    const texts = kinds.map(([, raw]) => hint(raw));
    expect(new Set(texts).size).toBe(kinds.length);
  });

  it('FR-012: the unknown-kind hint names the JSON path and the rule id', () => {
    const text = hint('FutureCheckExpected: synthetic');
    expect(text).toContain(PATH);
    expect(text).toContain('9500');
  });

  it.each([
    ['ValidItems: 380, 381', ['380', '381']],
    ['ValidTemplates: 0, 2, 3', ['0, 2, 3']],
    ['ValidChannels: Print, Kivra', ['Print', 'Kivra']],
    ['MinValue: 12.5', ['12.5']],
    ['MaxValue: 2500', ['2500']],
    ['MaxCount: Maximum number of items is 7.', ['7']],
    ['CanNotBeCombinedWith: BuyerReference', ['BuyerReference']],
    ['RequiredWhen: Document.Invoice.InvoiceTypeCode = 381', ['Document.Invoice.InvoiceTypeCode = 381']],
    ['OptionalWhen: Document.Invoice.InvoiceTypeCode = 380', ['Document.Invoice.InvoiceTypeCode = 380']],
    ['InvalidWhen: Document.Invoice.InvoiceTypeCode = 383', ['Document.Invoice.InvoiceTypeCode = 383']],
    ['ExpectedPattern: ^[0-9]{3}$', ['^[0-9]{3}$']],
    ['ValidationCriteria: (O1E) one of the keyed fields must exist', ['(O1E) one of the keyed fields must exist']],
    ['HasDependencies (AnyRequired): #9101, #9102', ['9101', '9102']],
  ] as const)('FR-012: "%s" hint carries its values', (raw, parts) => {
    for (const part of parts) expect(hint(raw)).toContain(part);
  });

  it('FR-012: AnyRequired and AllRequired dependency hints differ', () => {
    expect(hint('HasDependencies (AnyRequired): #1')).not.toBe(hint('HasDependencies (AllRequired): #1'));
  });

  it('FR-012: a long value list is cut after 20 values and says how many remain', () => {
    const values = Array.from({ length: 25 }, (_, i) => `v${i + 1}`);
    const text = hint(`ValidItems: ${values.join(', ')}`);
    expect(text).toContain('v20');
    expect(text).not.toContain('v21');
    expect(text).toMatch(/\b5\b/);
  });

  it('FR-012: a list of exactly 20 values is shown whole, with no remainder note', () => {
    const values = Array.from({ length: 20 }, (_, i) => `v${i + 1}`);
    const text = hint(`ValidItems: ${values.join(', ')}`);
    expect(text).toContain('v1, v2');
    expect(text).toContain('v20');
    expect(text).not.toMatch(/\b0\b|more|\.\.\./);
  });

  it('FR-012: empty entries in a value list are dropped', () => {
    expect(hint('ValidItems: a, , b,')).not.toMatch(/,\s*,/);
  });

  it('FR-012: repeated criteria give one hint', () => {
    expect(hintsFor(one(['Required', 'Required']))).toHaveLength(1);
  });
});

describe('decimal bounds (Story 4 #4, D-RULES-DECIMAL-BOUNDS)', () => {
  it.each([`MinValue: -${DECIMAL_LIMIT}`, `MinValue: -${DECIMAL_LIMIT}.00`, `MaxValue: ${DECIMAL_LIMIT}`, `MaxValue: ${DECIMAL_LIMIT}.00`])('Story 4 #4: %s -> no hint', (raw) => {
    expect(hintOf(raw)).toEqual([]);
  });

  it.each([`MaxValue: -${DECIMAL_LIMIT}`, `MinValue: ${DECIMAL_LIMIT}`, `MaxValue: ${DECIMAL_LIMIT}.5`, `MinValue: -${DECIMAL_LIMIT}.5`])('Story 4 #4: %s is a real bound -> hint kept', (raw) => {
    expect(hintOf(raw)).toHaveLength(1);
  });
});

describe('criterion grammar edges (Story 4 #1)', () => {
  it.each([
    ['MinValue: 1.25', 'min_value'],
    ['MinValue: -3', 'min_value'],
    ['MinValue: about 5', 'unknown'],
    ['MaxValue: 5 units', 'unknown'],
    ['MaxValue: 1.x', 'unknown'],
    ['MaxCount: Maximum number of items is 12.', 'max_count'],
    ['MaxCount: Maximum number of items is 12', 'max_count'],
    ['MaxCount: Maximum number of items is 12 lines', 'unknown'],
    ['MaxCount: no limit', 'unknown'],
    ['CanNotBeCombinedWith', 'unknown'],
    ['CanNotBeCombinedWith:', 'unknown'],
    ['ValidationCriteria:', 'unknown'],
    ['ExactCasingExpected: Print', 'exact_casing'],
    ['  Required  ', 'required'],
    ['HasDependencies(AllRequired):#1,#2', 'has_dependencies'],
    ['  HasDependencies (AnyRequired) #7 #8', 'has_dependencies'],
    ['See HasDependencies (AnyRequired): #7', 'unknown'],
    ['constructor', 'unknown'],
    ['toString: x', 'unknown'],
  ])('Story 4 #1, D-RULES-FREE-TEXT: "%s" -> %s', (raw, kind) => {
    expect(kindOf(raw)).toEqual([kind]);
  });

  it('Story 4 #1: a two-digit max count keeps both digits', () => {
    expect(hint('MaxCount: Maximum number of items is 12.')).toContain('12');
  });

  it('Story 4 #1: dependency ids are read without separators or #', () => {
    const text = hint('HasDependencies(AllRequired):#9101,#9102');
    expect(text).toContain('9101');
    expect(text).toContain('9102');
    expect(text).not.toContain('#');
  });

  it('D-RULES-UNKNOWN-KINDS: an unknown criterion keeps its raw text', () => {
    expect(one(['MinValue: about 5']).criteria).toEqual([expect.objectContaining({ kind: 'unknown', raw: 'MinValue: about 5' })]);
  });
});

describe('rule-level pattern (FR-012)', () => {
  it('FR-012, D-RULES-EXPECTED-PATTERN: a rule-level expected pattern becomes a pattern criterion when the list has none', () => {
    const rule = one(['Required'], { expectedPattern: '^[0-9]+$' });
    expect(rule.criteria.map((c) => c.kind)).toEqual(['required', 'pattern']);
    expect(hintsFor(rule).some((h) => h.includes('^[0-9]+$'))).toBe(true);
  });

  it('FR-012, D-RULES-EXPECTED-PATTERN: a rule-level pattern is not added again when the list already has one', () => {
    expect(one(['ExpectedPattern: ^[a-z]+$'], { expectedPattern: '^[0-9]+$' }).criteria.map((c) => c.kind)).toEqual(['pattern']);
  });
});

describe('dependencies (FR-012)', () => {
  it('FR-012: AllRequired is kept; any other operator text becomes null', () => {
    expect(one(['Required'], { dependencyOperator: 'AllRequired' }).dependencyOperator).toBe('AllRequired');
    expect(one(['Required'], { dependencyOperator: 'SomeRequired' }).dependencyOperator).toBeNull();
  });

  it('FR-012: the tree is read one level deep; grandchildren are dropped', () => {
    const grandchild = rawRule('9603', 'Document.Invoice.A.B.C', ['Required']);
    const child = rawRule('9602', 'Document.Invoice.A.B', ['Required'], { dependencyOperator: 'AllRequired', dependencies: [grandchild] });
    const rules = parseRules(rulesResponse([rawRule('9601', 'Document.Invoice.A', ['Required'], { dependencyOperator: 'AllRequired', dependencies: [child] })]));
    expect(rules.map((r) => r.id)).toEqual(['9601', '9602']);
    expect(rules[1]!.dependsOn).toEqual([]);
  });
});

describe('defensive reads (FR-041 part b)', () => {
  it.each([null, undefined, {}, { rules: null }, { rules: 5 }, { rules: {} }, { rules: 'x' }])('FR-012: rules answer %j -> no rules, no throw', (res) => {
    expect(parse(res)).toEqual([]);
  });

  it('FR-012: non-object nodes are skipped', () => {
    expect(parse({ rules: [null, [], 'x', 7, { id: '1', parameter: 'Document.A' }] }).map((r) => r.id)).toEqual(['1']);
  });

  it('FR-012: missing or odd node fields fall back to safe values', () => {
    const [rule] = parse({ rules: [{ id: 42, tag: 7, expectedPattern: 3, exampleValue: false, ruleCriterias: 'Required', dependencies: 'x' }] });
    expect(rule).toEqual({ id: '42', tag: null, parameter: '', jsonPath: '', criteria: [], expectedPattern: null, exampleValue: null, dependencyOperator: null, dependsOn: [] });
  });

  it('FR-012: non-string criteria and non-object children are skipped', () => {
    const [rule] = parse({ rules: [{ id: '1', parameter: 'Document.A', ruleCriterias: [1, null, 'Required', {}], dependencies: [null, 'x', { id: '2', parameter: 'Document.A.B' }] }] });
    expect(rule!.criteria.map((c) => c.kind)).toEqual(['required']);
    expect(rule!.dependsOn).toEqual(['2']);
  });
});
