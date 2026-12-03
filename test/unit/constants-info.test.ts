// FR-037 value lists: the code info tables cover exactly the code lists (phase-11 audit finding 2).
import { describe, expect, it } from 'vitest';
import { INVOICE_TYPE_CODE_INFO, INVOICE_TYPE_CODES, PAYMENT_MEANS_CODE_INFO, PAYMENT_MEANS_CODES } from '../../src/index.ts';

describe.each([
  ['INVOICE_TYPE_CODE_INFO', INVOICE_TYPE_CODE_INFO, INVOICE_TYPE_CODES],
  ['PAYMENT_MEANS_CODE_INFO', PAYMENT_MEANS_CODE_INFO, PAYMENT_MEANS_CODES],
] as const)('%s', (name, info, codes) => {
  it(`FR-037: phase-11 audit finding 2: ${name} keys equal the code list`, () => {
    expect(Object.keys(info).toSorted()).toEqual(codes.toSorted());
  });

  it(`FR-037: phase-11 audit finding 2: ${name} names and descriptions are non-empty`, () => {
    for (const code of codes) {
      const entry = (info as Record<string, { name: string; description: string }>)[code]!;
      expect(entry.name.trim() === '').toBe(false);
      expect(entry.description.trim() === '').toBe(false);
    }
  });
});
