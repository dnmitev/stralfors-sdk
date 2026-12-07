// Pins behaviour that mutation testing showed was unasserted (FR-047, FR-049).
import { describe, expect, it } from 'vitest';
import { checkAddressQuery, checkOrganizationQuery } from '../../src/catalog/checks.ts';
import { mapHttpError } from '../../src/errors/map.ts';
import { narrow } from '../helpers/kinds.ts';

const JSON_CT = { 'content-type': 'application/json; charset=utf-8' };
const ORG = 'catalog.routeForOrganization';
const ADDR = 'catalog.routeForAddress';
const thrown = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
};

describe('catalog list fields must be arrays', () => {
  const NON_ARRAYS = ['a string', { every: 'x' }, 42];
  const FIELDS = ['directories', 'directoryOrder', 'documentTypes'];
  const checks = [
    ['organisation', (q: unknown) => checkOrganizationQuery(q, ORG), { code: '0007', organizationNumber: 'org-0000000001' }],
    ['address', (q: unknown) => checkAddressQuery(q, ADDR), { code: '0007', address: 'addr-0000000001' }],
  ] as const;
  for (const [label, run, base] of checks) {
    for (const field of FIELDS) {
      it.each(NON_ARRAYS)(`FR-047: ${label} search, ${field} given as %j -> request_invalid naming ${field}`, (value) => {
        const e = narrow(thrown(() => run({ ...base, [field]: value })), 'request_invalid');
        expect(e.fields).toEqual([field]);
      });
    }
  }
});

describe('catalog 400 problem-details', () => {
  it.each([ORG, ADDR])('FR-049: %s 400 with an errors object and no compositeFault -> fields strictly []', (operation) => {
    const res = { status: 400, headers: JSON_CT, body: JSON.stringify({ errors: { '$.organizationNumber': ['bad'] } }) };
    const e = narrow(mapHttpError(res, { operation }), 'bad_request');
    expect(e.fields).toEqual([]);
  });
});
