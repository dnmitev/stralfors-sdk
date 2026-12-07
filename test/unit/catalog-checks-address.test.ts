// Local EDI Catalog request checks for the address operation (FR-047, Story 2).
// Errors are `request_invalid` and carry field names only, never values.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { checkAddressQuery } from '../../src/catalog/checks.ts';
import { narrow } from '../helpers/kinds.ts';

const OP = 'catalog.routeForAddress';
const base = (): Record<string, unknown> => ({ code: '0007', address: 'example.com:0000' });
const withQ = (extra: Record<string, unknown>, drop: string[] = []) => {
  const q = { ...base(), ...extra };
  for (const k of drop) delete q[k];
  return q;
};
const thrown = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
};
const fieldsOf = (q: unknown) => narrow(thrown(() => checkAddressQuery(q, OP)), 'request_invalid').fields.toSorted();

describe('address', () => {
  it('FR-047: a non-blank address passes', () => {
    expect(() => checkAddressQuery(base(), OP)).not.toThrow();
  });

  it.each([
    ['empty', ''],
    ['blank', '  \t'],
    ['a number', 42],
    ['null', null],
    ['an array', ['example.com:0000']],
  ])('FR-047: an address that is %s -> request_invalid naming address', (_label, address) => {
    expect(fieldsOf(withQ({ address }))).toEqual(['address']);
  });

  it('FR-047: both identifiers -> request_invalid naming both', () => {
    expect(fieldsOf(withQ({ organizationNumber: 'org-0000000001' }))).toEqual(['address', 'organizationNumber']);
  });

  it('FR-047: neither identifier -> request_invalid naming both', () => {
    expect(fieldsOf(withQ({}, ['address']))).toEqual(['address', 'organizationNumber']);
  });
});

describe('shared rules', () => {
  it('FR-047, D-CATALOG-ICD-CODE: a known code passes', () => {
    expect(() => checkAddressQuery(withQ({ code: '0088' }), OP)).not.toThrow();
  });

  it.each(['abcd', '00070', ' 0007', 7, null])('FR-047, D-CATALOG-ICD-CODE: a code of %j -> request_invalid naming code', (code) => {
    expect(fieldsOf(withQ({ code }))).toEqual(['code']);
  });

  it('FR-047, D-CATALOG-ICD-CODE: a missing code -> request_invalid naming code', () => {
    expect(fieldsOf(withQ({}, ['code']))).toEqual(['code']);
  });

  it('FR-047, D-CATALOG-DIRECTORIES-INVALID: an unknown directory -> request_invalid naming directories', () => {
    expect(fieldsOf(withQ({ directories: ['PEPPOL', 'NOPE'] }))).toEqual(['directories']);
  });

  it('FR-047, D-CATALOG-ORDER-INVALID: TIEKE in directoryOrder passes (accepted)', () => {
    expect(() => checkAddressQuery(withQ({ directoryOrder: ['TIEKE', 'PEPPOL'] }), OP)).not.toThrow();
  });

  it('FR-047, D-CATALOG-ORDER-INVALID: an unknown directory in the order -> request_invalid naming directoryOrder', () => {
    expect(fieldsOf(withQ({ directoryOrder: ['NOPE'] }))).toEqual(['directoryOrder']);
  });

  it('FR-047: an unknown document type -> request_invalid naming documentTypes', () => {
    expect(fieldsOf(withQ({ documentTypes: ['PAYSLIP'] }))).toEqual(['documentTypes']);
  });

  it('FR-047: sender and tenantId are never checked', () => {
    expect(() => checkAddressQuery(withQ({ sender: 42, tenantId: { x: 1 } }), OP)).not.toThrow();
  });

  it('FR-047: several failures are all named in one error', () => {
    expect(fieldsOf({ code: 'abcd', address: ' ', directories: ['NOPE'], directoryOrder: ['NOPE'], documentTypes: ['NOPE'] })).toEqual([
      'address', 'code', 'directories', 'directoryOrder', 'documentTypes',
    ]);
  });

  it.each([null, undefined, 42, 'query', []])('FR-047: a non-object query (%j) -> request_invalid and never another error', (q) => {
    expect(fieldsOf(q)).toEqual(expect.arrayContaining(['code']));
  });
});

describe('error shape', () => {
  it('FR-047: the error carries the operation and is not retryable', () => {
    const e = narrow(thrown(() => checkAddressQuery(withQ({}, ['code']), OP)), 'request_invalid');
    expect({ operation: e.operation, retryable: e.retryable }).toEqual({ operation: OP, retryable: false });
  });

  it('FR-047, SC-013: the error names fields only, never the rejected values', () => {
    const bad = { code: `code-${randomUUID()}`, address: 7_777_777, directories: [`dir-${randomUUID()}`], organizationNumber: `org-${randomUUID()}` };
    const e = thrown(() => checkAddressQuery(bad, OP)) as Error;
    const secrets = [bad.code, ...bad.directories, bad.organizationNumber, '7777777'];
    for (const text of [e.message, JSON.stringify(e), inspect(e, { depth: 5 }), JSON.stringify(Object.values(e))]) {
      for (const s of secrets) expect(text).not.toContain(s);
    }
  });
});
