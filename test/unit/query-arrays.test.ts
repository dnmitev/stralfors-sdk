import { describe, expect, it } from 'vitest';
import { withQuery } from '../../src/omni/documents.ts';

describe('withQuery arrays', () => {
  it('FR-045: an array value is appended once per item, in order', () => {
    expect(withQuery('/p', { directories: ['PEPPOL', 'NEMHANDEL'] })).toBe('/p?directories=PEPPOL&directories=NEMHANDEL');
  });

  it('FR-045: an empty array is omitted', () => {
    expect(withQuery('/p', { directories: [] })).toBe('/p');
  });

  it('FR-045: undefined is omitted', () => {
    expect(withQuery('/p', { a: undefined, b: '1' })).toBe('/p?b=1');
  });

  it('FR-045: a caller-joined comma value is written as %2C', () => {
    expect(withQuery('/p', { directoryOrder: 'PEPPOL,KIVRA' })).toBe('/p?directoryOrder=PEPPOL%2CKIVRA');
  });

  it('FR-045: scalar values keep their behaviour', () => {
    expect(withQuery('/p', { code: '0192', n: 3 })).toBe('/p?code=0192&n=3');
  });
});
