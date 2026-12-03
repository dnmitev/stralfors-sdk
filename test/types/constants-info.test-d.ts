import { describe, expectTypeOf, it } from 'vitest';
import { INVOICE_TYPE_CODE_INFO, PAYMENT_MEANS_CODE_INFO, type InvoiceTypeCode, type PaymentMeansCode } from '../../src/index.js';

describe('code info tables', () => {
  it('FR-037: phase-11 audit finding 2: keys are typed as the code unions', () => {
    expectTypeOf<keyof typeof INVOICE_TYPE_CODE_INFO>().toEqualTypeOf<InvoiceTypeCode>();
    expectTypeOf<keyof typeof PAYMENT_MEANS_CODE_INFO>().toEqualTypeOf<PaymentMeansCode>();
    expectTypeOf(INVOICE_TYPE_CODE_INFO['380']).toEqualTypeOf<{ readonly name: string; readonly description: string }>();
  });
});
