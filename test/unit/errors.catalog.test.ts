import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { mapHttpError } from '../../src/errors/map.ts';
import { narrow } from '../helpers/kinds.ts';

const JSON_CT = { 'content-type': 'application/json; charset=utf-8' };
const CATALOG = { operation: 'catalog.routeForOrganization' };
const FAKE_ORG = '5560000000-EXAMPLE';
const FAKE_FAULT_CODE = 'EXAMPLE-FAULT-0001';
const fault = (faultMessage: string) => ({
  status: 400,
  headers: JSON_CT,
  body: JSON.stringify({ compositeFault: { faults: [{ faultCode: FAKE_FAULT_CODE, faultMessage }] } }),
});
const renderings = (e: Error): string[] => [JSON.stringify(e), inspect(e, { showHidden: false, depth: 10 }), JSON.stringify({ ...e }), Object.values(e).map(String).join('|')];

describe('catalog error mapping', () => {
  it('FR-049 D-CATALOG-ERROR-SHAPE: compositeFault without paramValues -> bad_request, status kept, not retryable', () => {
    const e = mapHttpError(fault('Something is wrong'), CATALOG);
    expect(e.kind).toBe('bad_request');
    expect(e.status).toBe(400);
    expect(e.retryable).toBe(false);
  });

  it.each(['ICD code not valid for example', 'the icd CODE NOT VALID'])('FR-049 D-CATALOG-ICD-CODE: message %j -> fields [code]', (m) => {
    expect(narrow(mapHttpError(fault(m), CATALOG), 'bad_request').fields).toEqual(['code']);
  });

  it('FR-049 D-CATALOG-ICD-CODE: any other message -> fields []', () => {
    expect(narrow(mapHttpError(fault('Something else'), CATALOG), 'bad_request').fields).toEqual([]);
  });

  it('FR-050: vendor message and faultCode are absent from every rendering', () => {
    const e = mapHttpError(fault('ICD code not valid, vendor words'), CATALOG);
    expect(Object.keys(e)).not.toContain('faults');
    for (const r of renderings(e)) {
      expect(r).not.toContain('vendor words');
      expect(r).not.toContain(FAKE_FAULT_CODE);
    }
  });

  it('FR-050: a planted organisation number in a vendor message never appears in any rendering', () => {
    const e = mapHttpError(fault(`Unknown company ${FAKE_ORG}`), CATALOG);
    for (const r of [...renderings(e), String(e), e.message, e.stack ?? '']) expect(r).not.toContain(FAKE_ORG);
  });

  it('D-CATALOG-ERROR-SHAPE: the same body for an Omni operation stays validation_failed', () => {
    expect(mapHttpError(fault('x'), { operation: 'omni.invoices.validate' }).kind).toBe('validation_failed');
  });

  it('FR-049 D-ROUTE-404: a non-JSON 404 on a catalog operation -> route_not_found', () => {
    const e = mapHttpError({ status: 404, headers: { 'content-type': 'text/plain' }, body: 'Not Found' }, CATALOG);
    expect(e.kind).toBe('route_not_found');
  });
});
