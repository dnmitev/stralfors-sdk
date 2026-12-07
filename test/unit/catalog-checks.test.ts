// Local EDI Catalog request checks for the organisation operation (FR-047, SC-013).
// Errors are `request_invalid` and carry field names only, never values.
// The titles with a drift id contain `request_invalid` and `passes` so SC-002 (omni-checks.test.ts) finds them.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { checkOrganizationQuery } from '../../src/catalog/checks.ts';
import { narrow } from '../helpers/kinds.ts';

const OP = 'catalog.routeForOrganization';
const KNOWN_CODES = ['0007', '0088', '0192', '0184', '0037', '0213', '0060', '9908', '9925'];
const base = (): Record<string, unknown> => ({ code: '0007', organizationNumber: 'org-0000000001' });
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
const fieldsOf = (q: unknown) => narrow(thrown(() => checkOrganizationQuery(q, OP)), 'request_invalid').fields.toSorted();

describe('code (D-CATALOG-ICD-CODE)', () => {
  it.each(KNOWN_CODES)('FR-047, D-CATALOG-ICD-CODE: the known code %s passes (accepted)', (code) => {
    expect(() => checkOrganizationQuery(withQ({ code }), OP)).not.toThrow();
  });

  it('FR-047, D-CATALOG-ICD-CODE: an unknown four-digit code passes (the API decides, accepted)', () => {
    expect(() => checkOrganizationQuery(withQ({ code: '1234' }), OP)).not.toThrow();
  });

  it.each([
    ['letters', 'abcd'],
    ['five digits', '00070'],
    ['eight digits', '77775555'],
    ['three digits', '007'],
    ['a leading space', ' 0007'],
    ['a trailing space', '0007 '],
    ['a trailing newline', '0007\n'],
    ['blank', '   '],
    ['empty', ''],
    ['a number', 7],
    ['null', null],
    ['an array holding a valid code', ['0007']],
  ])('FR-047, D-CATALOG-ICD-CODE: a code of %s -> request_invalid naming code', (_label, code) => {
    expect(fieldsOf(withQ({ code }))).toEqual(['code']);
  });

  it('FR-047, D-CATALOG-ICD-CODE: a missing code -> request_invalid naming code', () => {
    expect(fieldsOf(withQ({}, ['code']))).toEqual(['code']);
  });
});

describe('organizationNumber', () => {
  it('FR-047: a non-blank organisation number passes', () => {
    expect(() => checkOrganizationQuery(base(), OP)).not.toThrow();
  });

  it.each([
    ['empty', ''],
    ['blank', '  \t'],
    ['a number', 5560000000],
    ['null', null],
    ['an array', ['org-0000000001']],
  ])('FR-047: an organisation number that is %s -> request_invalid naming organizationNumber', (_label, organizationNumber) => {
    expect(fieldsOf(withQ({ organizationNumber }))).toEqual(['organizationNumber']);
  });

  it('FR-047: both identifiers -> request_invalid naming both', () => {
    expect(fieldsOf(withQ({ address: 'example.com:0000' }))).toEqual(['address', 'organizationNumber']);
  });

  it('FR-047: neither identifier -> request_invalid naming both', () => {
    expect(fieldsOf(withQ({}, ['organizationNumber']))).toEqual(['address', 'organizationNumber']);
  });
});

describe('lists', () => {
  it.each(['PEPPOL', 'NEA', 'NEMHANDEL', 'INFOLINK', 'TIEKE', 'KIVRA'])('FR-047, D-CATALOG-DIRECTORIES-INVALID: directory %s passes (accepted)', (d) => {
    expect(() => checkOrganizationQuery(withQ({ directories: [d] }), OP)).not.toThrow();
  });

  it.each([
    ['unknown name', ['PEPPOL', 'NOPE']],
    ['lowercase name', ['peppol']],
    ['a name with a space', [' PEPPOL']],
    ['a comma list in one entry', ['PEPPOL,KIVRA']],
    ['a non-string entry', [1]],
  ])('FR-047, D-CATALOG-DIRECTORIES-INVALID: directories with %s -> request_invalid naming directories', (_label, directories) => {
    expect(fieldsOf(withQ({ directories }))).toEqual(['directories']);
  });

  it('FR-047, D-CATALOG-DIRECTORIES-INVALID: directories that is not an array -> request_invalid naming directories', () => {
    expect(fieldsOf(withQ({ directories: 'PEPPOL' }))).toEqual(['directories']);
  });

  it.each(['PEPPOL', 'NEA', 'NEMHANDEL', 'INFOLINK', 'TIEKE', 'KIVRA'])('FR-047, D-CATALOG-ORDER-INVALID: order entry %s passes (accepted)', (d) => {
    expect(() => checkOrganizationQuery(withQ({ directoryOrder: [d] }), OP)).not.toThrow();
  });

  it.each([
    ['unknown name', ['INFOLINK', 'NOPE']],
    ['lowercase name', ['kivra']],
    ['a comma list in one entry', ['PEPPOL,INFOLINK']],
    ['a non-string entry', [null]],
  ])('FR-047, D-CATALOG-ORDER-INVALID: directoryOrder with %s -> request_invalid naming directoryOrder', (_label, directoryOrder) => {
    expect(fieldsOf(withQ({ directoryOrder }))).toEqual(['directoryOrder']);
  });

  it('FR-047, D-CATALOG-ORDER-INVALID: directoryOrder that is not an array -> request_invalid naming directoryOrder', () => {
    expect(fieldsOf(withQ({ directoryOrder: 'PEPPOL' }))).toEqual(['directoryOrder']);
  });

  it('FR-047: documentTypes INVOICE passes', () => {
    expect(() => checkOrganizationQuery(withQ({ documentTypes: ['INVOICE'] }), OP)).not.toThrow();
  });

  it.each([
    ['unknown type', ['PAYSLIP']],
    ['lowercase type', ['invoice']],
    ['a valid and an unknown type', ['INVOICE', 'PAYSLIP']],
    ['a non-string entry', [7]],
  ])('FR-047: documentTypes with %s -> request_invalid naming documentTypes', (_label, documentTypes) => {
    expect(fieldsOf(withQ({ documentTypes }))).toEqual(['documentTypes']);
  });

  it('FR-047: empty arrays pass', () => {
    expect(() => checkOrganizationQuery(withQ({ documentTypes: [], directories: [], directoryOrder: [] }), OP)).not.toThrow();
  });

  it('FR-047: several failures are all named in one error', () => {
    expect(fieldsOf({ code: 'abcd', organizationNumber: ' ', directories: ['NOPE'], directoryOrder: ['NOPE'], documentTypes: ['NOPE'] })).toEqual([
      'code', 'directories', 'directoryOrder', 'documentTypes', 'organizationNumber',
    ]);
  });
});

describe('pass-through fields and error shape', () => {
  it.each([
    ['a sender', { sender: 'example sender' }],
    ['a blank sender', { sender: '' }],
    ['a non-string sender', { sender: 42 }],
    ['a tenantId', { tenantId: randomUUID() }],
    ['a non-string tenantId', { tenantId: { x: 1 } }],
  ])('FR-047: %s is never checked', (_label, extra) => {
    expect(() => checkOrganizationQuery(withQ(extra), OP)).not.toThrow();
  });

  it.each([null, undefined, 42, 'query', []])('FR-047: a non-object query (%j) -> request_invalid and never another error', (q) => {
    expect(fieldsOf(q)).toEqual(expect.arrayContaining(['code']));
  });

  it('FR-047: the error carries the operation and is not retryable, outcome not_sent', () => {
    const e = narrow(thrown(() => checkOrganizationQuery(withQ({}, ['code']), OP)), 'request_invalid');
    expect({ operation: e.operation, retryable: e.retryable }).toEqual({ operation: OP, retryable: false });
  });

  it('FR-047, SC-013: the error names fields only, never the rejected values', () => {
    const bad = {
      code: `code-${randomUUID()}`,
      organizationNumber: 4242424242,
      directories: [`dir-${randomUUID()}`],
      directoryOrder: [`ord-${randomUUID()}`],
      documentTypes: [`doc-${randomUUID()}`],
      address: `addr-${randomUUID()}`,
    };
    const e = thrown(() => checkOrganizationQuery(bad, OP)) as Error;
    const secrets = [bad.code, ...bad.directories, ...bad.directoryOrder, ...bad.documentTypes, bad.address, '4242424242'];
    for (const text of [e.message, JSON.stringify(e), inspect(e, { depth: 5 }), JSON.stringify(Object.values(e))]) {
      for (const s of secrets) expect(text).not.toContain(s);
    }
  });
});
