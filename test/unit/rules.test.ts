// Rule-tree parsing and hints (Story 4 #1, #2, #4; FR-012).
import { describe, expect, it } from 'vitest';
import { hintsFor, parseRules } from '../../src/helpers.ts';
import { CRITERIA, DECIMAL_LIMIT, KINDS_TREE, UNKNOWN_CRITERION, rawRule, rulesResponse, type KnownKind } from '../helpers/fixtures/rules.ts';

const one = (criteria: string[], parameter = 'Document.Invoice.Note') => parseRules(rulesResponse([rawRule('9500', parameter, criteria)]))[0]!;

const kindsTree = () => parseRules(KINDS_TREE);

describe('criterion classification', () => {
  it.each(Object.entries(CRITERIA) as [KnownKind, string][])('Story 4 #1, FR-012, D-RULES-FREE-TEXT: %s is classified from "%s"', (kind, raw) => {
    const id = KINDS_TREE.rules.find((r) => r.ruleCriterias?.[0] === raw)!.id;
    expect(kindsTree().find((r) => r.id === id)?.criteria.map((c) => c.kind)).toEqual([kind]);
  });

  it('Story 4 #1, D-RULES-UNKNOWN-KINDS: other text -> unknown with the raw text and the rule id kept', () => {
    const rule = kindsTree().find((r) => r.id === '9099');
    expect(rule?.criteria).toEqual([{ kind: 'unknown', raw: UNKNOWN_CRITERION }]);
  });
});

describe('paths', () => {
  it('Story 4 #2, FR-012, D-RULES-PARTY-SEGMENT: PascalCase parameter with [] -> camelCase JSON path, parameter kept', () => {
    const rule = one(['Required'], 'Document.Invoice.PaymentMeans[].PaymentId');
    expect(rule.parameter).toBe('Document.Invoice.PaymentMeans[].PaymentId');
    expect(rule.jsonPath).toBe('document.invoice.paymentMeans[].paymentId');
  });

  it('Story 4 #2: an all-caps segment lowers only its first letter (STT -> sTT, the request key)', () => {
    expect(one(['Required'], 'Document.DocumentHeader.STT.ExternalDocId').jsonPath).toBe('document.documentHeader.sTT.externalDocId');
  });
});

describe('rule fields', () => {
  it('FR-012: id, tag, expected pattern and example value are carried over', () => {
    const [rule] = parseRules(rulesResponse([rawRule('9501', 'Document.Invoice.Id', ['Required'], { tag: 'Template0', expectedPattern: '^[A-Z]{2}$', exampleValue: 'AB' })]));
    expect(rule).toMatchObject({ id: '9501', tag: 'Template0', expectedPattern: '^[A-Z]{2}$', exampleValue: 'AB' });
  });

  it('FR-012: one level of dependencies -> dependsOn with the child rule ids and the operator', () => {
    const tree = rulesResponse([
      rawRule('9600', 'Document.Invoice.AccountingCustomerParty', ['Required'], {
        dependencyOperator: 'AnyRequired',
        dependencies: [rawRule('9601', 'Document.Invoice.AccountingCustomerParty.EndpointId', ['Required']), rawRule('9602', 'Document.Invoice.AccountingCustomerParty.PartyName[].Name', ['Required'])],
      }),
    ]);
    const rules = parseRules(tree);
    expect(rules.find((r) => r.id === '9600')).toMatchObject({ dependencyOperator: 'AnyRequired', dependsOn: ['9601', '9602'] });
    expect(rules.map((r) => r.id).toSorted()).toEqual(['9600', '9601', '9602']);
  });

  it('FR-012: a rule without dependencies -> dependsOn [] and operator null', () => {
    expect(one(['Required'])).toMatchObject({ dependencyOperator: null, dependsOn: [] });
  });
});

describe('hints', () => {
  it('Story 4 #4, FR-012, D-RULES-DECIMAL-BOUNDS: min/max at the full decimal range -> no hint', () => {
    const hints = hintsFor(one([`MinValue: -${DECIMAL_LIMIT}`, `MaxValue: ${DECIMAL_LIMIT}`, `MaxValue: ${DECIMAL_LIMIT}.0`]));
    expect(hints.filter((h) => h.includes(DECIMAL_LIMIT))).toEqual([]);
  });

  it('Story 4 #4, FR-012: a real min/max bound keeps its hint', () => {
    const hints = hintsFor(one(['MinValue: 10', 'MaxValue: 2500']));
    expect(hints.some((h) => h.includes('10'))).toBe(true);
    expect(hints.some((h) => h.includes('2500'))).toBe(true);
  });
});
