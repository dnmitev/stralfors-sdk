// Phase-06 audit fixes for the offline check: key presence, dependency children and empty strings
// (FR-013, FR-014, Story 4 #3; contracts/public-api.md localCheck notes).
import { describe, expect, it } from 'vitest';
import { localCheck, parseRules } from '../../src/helpers.ts';
import { TODAY, rawRule, rulesResponse, type RawRule } from '../helpers/fixtures/rules.ts';

const check = (document: unknown, ...r: RawRule[]) => localCheck(document, parseRules(rulesResponse(r)), TODAY);
const ids = (document: unknown, ...r: RawRule[]) => check(document, ...r).map((f) => f.ruleId).toSorted();
const allRequired = (over: Partial<RawRule> = {}) =>
  rawRule('9810', 'Document.Invoice.AccountingCustomerParty', ['Optional'], {
    dependencyOperator: 'AllRequired',
    dependencies: [
      rawRule('9811', 'Document.Invoice.AccountingCustomerParty.EndpointId', ['Required']),
      rawRule('9812', 'Document.Invoice.AccountingCustomerParty.PostalAddress.PostalZone', ['NumericExpected']),
    ],
    ...over,
  });
const onNote = (criteria: string[]) => rawRule('9830', 'Document.Invoice.Note', criteria);

describe('key presence is case-insensitive, value checks use the exact key', () => {
  const typeCodeRequired = rawRule('9801', 'Document.Letter.TypeCode', ['Required']);

  it('FR-013, D-RULES-KEY-CASING: Required on Document.Letter.TypeCode with the letter key spelled TypeCode -> no finding', () => {
    expect(check({ letter: { TypeCode: 'LTR' } }, typeCodeRequired)).toEqual([]);
  });

  it('FR-013, D-RULES-KEY-CASING: Required on a key absent in every casing -> finding', () => {
    expect(ids({ letter: { id: 'LTR-1' } }, typeCodeRequired)).toEqual(['9801']);
  });

  it('FR-014, D-RULES-KEY-CASING: a pattern rule does not check the value under a differently cased key -> no finding', () => {
    expect(check({ letter: { TypeCode: 'not-digits' } }, rawRule('9802', 'Document.Letter.TypeCode', ['ExpectedPattern: ^[0-9]+$']))).toEqual([]);
  });

  it('FR-013, D-RULES-KEY-CASING: CanNotBeCombinedWith sees the other field under a differently cased key -> finding', () => {
    expect(ids({ invoice: { note: 'x', BuyerReference: 'y' } }, rawRule('9803', 'Document.Invoice.Note', ['CanNotBeCombinedWith: BuyerReference']))).toEqual(['9803']);
  });
});

describe('dependency children apply only when the parent value is present', () => {
  it.each([[{}], [{ accountingCustomerParty: null }]])('FR-014: parent absent (%j) -> no finding from the children, Required included', (invoice) => {
    expect(check({ invoice }, allRequired())).toEqual([]);
  });

  it('FR-014: parent absent, sibling path of a child present -> the child is still not enforced', () => {
    const parent = rawRule('9815', 'Document.Invoice.BuyerReference', ['Optional'], {
      dependencyOperator: 'AllRequired',
      dependencies: [rawRule('9816', 'Document.Invoice.OrderReference.Id', ['Required'])],
    });
    expect(check({ invoice: { orderReference: {} } }, parent)).toEqual([]);
  });

  it('FR-013: parent present -> the children are enforced', () => {
    expect(ids({ invoice: { accountingCustomerParty: { postalAddress: { postalZone: '12A' } } } }, allRequired())).toEqual(['9811', '9812']);
  });

  it('FR-014: AnyRequired named only in the HasDependencies criterion text -> children exempt from their own Required', () => {
    const parent = rawRule('9820', 'Document.Invoice.AccountingCustomerParty', ['Optional', 'HasDependencies (AnyRequired): #9821, #9822'], {
      dependencyOperator: null,
      dependencies: [
        rawRule('9821', 'Document.Invoice.AccountingCustomerParty.EndpointId', ['Required']),
        rawRule('9822', 'Document.Invoice.AccountingCustomerParty.Contact', ['Required']),
      ],
    });
    expect(check({ invoice: { accountingCustomerParty: { contact: { name: 'x' } } } }, parent)).toEqual([]);
  });

  it('FR-014: AnyRequired via dependencyOperator -> children exempt from their own Required', () => {
    expect(check({ invoice: { accountingCustomerParty: { postalAddress: {} } } }, allRequired({ dependencyOperator: 'AnyRequired' }))).toEqual([]);
  });
});

describe('an empty string counts as absent for every kind except Required', () => {
  it.each([
    ['NumericExpected'],
    ['DecimalExpected'],
    ['ExpectedPattern: ^[0-9]+$'],
    ['MinValue: 10'],
    ['MaxValue: -10'],
    ['ValidItems: 380, 381'],
    ['CanNotBeCombinedWith: BuyerReference'],
  ])('FR-014: %s on an empty string -> no finding', (criterion) => {
    expect(check({ invoice: { note: '', buyerReference: 'y' } }, onNote([criterion]))).toEqual([]);
  });

  it('FR-014: CanNotBeCombinedWith where the other field is an empty string -> no finding', () => {
    expect(check({ invoice: { note: 'x', buyerReference: '' } }, onNote(['CanNotBeCombinedWith: BuyerReference']))).toEqual([]);
  });

  it('FR-013: Required on an empty string -> finding', () => {
    expect(ids({ invoice: { note: '' } }, onNote(['Required']))).toEqual(['9830']);
  });
});
