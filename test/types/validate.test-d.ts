import { describe, expectTypeOf, it } from 'vitest';
import type { CallOptions, InvoiceDocument, LetterDocument, SendRequest, StralforsClient, ValidateResult } from '../../src/index.js';

declare const client: StralforsClient;
declare const invoice: InvoiceDocument;
declare const letter: LetterDocument;

describe('validate types', () => {
  it('FR-031: SendRequest and ValidateResult are exported, not any', () => {
    expectTypeOf<SendRequest<InvoiceDocument>>().not.toBeAny();
    expectTypeOf<ValidateResult>().not.toBeAny();
    expectTypeOf(client.omni.invoices.validate).not.toBeAny();
    expectTypeOf(client.omni.letters.validate).not.toBeAny();
  });

  it('FR-031: SendRequest has actionId, consignmentId and the document', () => {
    expectTypeOf<SendRequest<InvoiceDocument>>().toEqualTypeOf<{ actionId: string; consignmentId: string; document: InvoiceDocument }>();
  });

  it('FR-031: validate takes the SendRequest of its document type and CallOptions', () => {
    expectTypeOf(client.omni.invoices.validate).parameter(0).toEqualTypeOf<SendRequest<InvoiceDocument>>();
    expectTypeOf(client.omni.letters.validate).parameter(0).toEqualTypeOf<SendRequest<LetterDocument>>();
    expectTypeOf(client.omni.invoices.validate).parameter(1).toEqualTypeOf<CallOptions | undefined>();
  });

  it('FR-031: validate without actionId or consignmentId does not compile', () => {
    type Req = SendRequest<InvoiceDocument>;
    expectTypeOf<{ consignmentId: string; document: InvoiceDocument }>().not.toExtend<Req>();
    expectTypeOf<{ actionId: string; document: InvoiceDocument }>().not.toExtend<Req>();
    expectTypeOf<{ actionId: string; consignmentId: string }>().not.toExtend<Req>();
    expectTypeOf<{ actionId: string; consignmentId: string; document: InvoiceDocument }>().toExtend<Req>();
  });

  it('FR-031: an invoice document is not accepted by letters.validate, nor a letter by invoices.validate', () => {
    expectTypeOf<SendRequest<InvoiceDocument>>().not.toExtend<SendRequest<LetterDocument>>();
    expectTypeOf<SendRequest<LetterDocument>>().not.toExtend<SendRequest<InvoiceDocument>>();
    expectTypeOf({ actionId: '', consignmentId: '', document: invoice }).toExtend<SendRequest<InvoiceDocument>>();
    expectTypeOf({ actionId: '', consignmentId: '', document: letter }).toExtend<SendRequest<LetterDocument>>();
  });

  it('FR-006: validate offers no test option that could turn it into a real send', () => {
    expectTypeOf<NonNullable<Parameters<typeof client.omni.invoices.validate>[1]>>().not.toHaveProperty('test');
    expectTypeOf<CallOptions>().not.toHaveProperty('test');
  });

  it('FR-007: validate resolves to ValidateResult with the consignment id used', () => {
    expectTypeOf(client.omni.invoices.validate).returns.resolves.toEqualTypeOf<ValidateResult>();
    expectTypeOf(client.omni.letters.validate).returns.resolves.toEqualTypeOf<ValidateResult>();
    expectTypeOf<ValidateResult['ok']>().toEqualTypeOf<true>();
    expectTypeOf<ValidateResult['consignmentIdUsed']>().toEqualTypeOf<string>();
    expectTypeOf<ValidateResult['guid']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ValidateResult['isTest']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<ValidateResult['document']>().not.toBeAny();
    expectTypeOf<ValidateResult['document']>().toExtend<object | undefined>();
  });
});
