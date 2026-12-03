// Full v2 document types (FR-036): every field group is typed, nothing passes through an index
// signature, `unknown` or `any`. Field names pinned here are the ones spec.md FR-036 and
// data-model.md name; the rest of each group is covered by the recursive guard.
import { describe, expectTypeOf, it } from 'vitest';
import type { DocumentHeader, Invoice, InvoiceDocument, IsoDate, Letter, LetterDocument, OmniChannelName, TemplateParameter } from '../../src/index.js';

/** `true` when `T` or anything inside it is `any`, `unknown` or has a string index signature. */
type Loose<T> = 0 extends 1 & T
  ? true
  : unknown extends T
    ? true
    : T extends readonly (infer E)[]
      ? Loose<E>
      : T extends string | number | boolean | bigint | null | undefined
        ? false
        : T extends object
          ? string extends keyof T
            ? true
            : { [K in keyof T]-?: Loose<Exclude<T[K], undefined>> }[keyof T] extends false
              ? false
              : true
          : false;

type Field<T, K extends keyof NonNullable<T>> = NonNullable<NonNullable<T>[K]>;
type Elem<T> = NonNullable<T> extends readonly (infer E)[] ? E : never;

describe('v2 document types (FR-036)', () => {
  it('FR-036: the document types are exported, not any', () => {
    expectTypeOf<DocumentHeader>().not.toBeAny();
    expectTypeOf<Invoice>().not.toBeAny();
    expectTypeOf<Letter>().not.toBeAny();
    expectTypeOf<InvoiceDocument>().not.toBeAny();
    expectTypeOf<LetterDocument>().not.toBeAny();
    expectTypeOf<IsoDate>().not.toBeAny();
  });

  it('FR-036: header, invoice body and letter body have no index signature', () => {
    expectTypeOf<string>().not.toExtend<keyof DocumentHeader>();
    expectTypeOf<string>().not.toExtend<keyof Invoice>();
    expectTypeOf<string>().not.toExtend<keyof Letter>();
  });

  it('FR-036: no field group of an invoice document is any, unknown or index-typed', () => {
    expectTypeOf<Loose<InvoiceDocument>>().toEqualTypeOf<false>();
  });

  it('FR-036: no field group of a letter document is any, unknown or index-typed', () => {
    expectTypeOf<Loose<LetterDocument>>().toEqualTypeOf<false>();
  });

  it('FR-008, D-OMNI-TIMESTAMP: the header timestamp is a string', () => {
    expectTypeOf<DocumentHeader['timeStamp']>().not.toBeAny();
    expectTypeOf<NonNullable<DocumentHeader['timeStamp']>>().toExtend<string>();
  });

  it('FR-008: IsoDate is a string type and the invoice issue date is an IsoDate', () => {
    expectTypeOf<IsoDate>().toExtend<string>();
    expectTypeOf<Invoice['issueDate']>().toEqualTypeOf<IsoDate | undefined>();
  });

  it('FR-036: header groups named by the data model are typed', () => {
    expectTypeOf<DocumentHeader['channelPriority']>().toEqualTypeOf<OmniChannelName[] | undefined>();
    expectTypeOf<DocumentHeader['templateParameter']>().toEqualTypeOf<TemplateParameter | undefined>();
    expectTypeOf<Field<DocumentHeader, 'sTT'>>().toHaveProperty('externalDocId');
    expectTypeOf<Elem<DocumentHeader['customData']>>().toEqualTypeOf<{ key: string; value: string }>();
  });

  it('FR-036: channel metadata uses the lowerCamelCase metadata keys of invoices and letters', () => {
    type Meta = Field<DocumentHeader, 'channelMetadata'>;
    type Keys = 'eBrevWeMail' | 'weMailNO' | 'eMail' | 'eInvoice' | 'kivra' | 'digipost' | 'custom' | 'sms' | 'edi' | 'physicalMail' | 'minaMeddelanden';
    expectTypeOf<Meta>().not.toBeAny();
    expectTypeOf<string>().not.toExtend<keyof Meta>();
    expectTypeOf<Keys>().toExtend<keyof Meta>();
    expectTypeOf<Meta>().toHaveProperty('kivra');
    expectTypeOf<Meta>().toHaveProperty('digipost');
    expectTypeOf<Meta>().not.toHaveProperty('Kivra');
    expectTypeOf<Meta>().not.toHaveProperty('Digipost');
  });

  it('FR-036: invoice parties carry address, contact, identification, legal entity and tax scheme', () => {
    type Groups = 'postalAddress' | 'contact' | 'partyIdentification' | 'partyLegalEntity' | 'partyTaxScheme';
    type Supplier = Field<Field<Invoice, 'accountingSupplierParty'>, 'party'>;
    type Buyer = Field<Field<Invoice, 'buyerCustomerParty'>, 'party'>;
    expectTypeOf<Supplier>().not.toBeAny();
    expectTypeOf<Buyer>().not.toBeAny();
    expectTypeOf<Groups>().toExtend<keyof Supplier>();
    expectTypeOf<Groups>().toExtend<keyof Buyer>();
  });

  it('FR-036 D-01: invoice and letter parties wrap their fields in `party`', () => {
    type Wrapped =
      | Field<Invoice, 'accountingSupplierParty'>
      | Field<Invoice, 'accountingCustomerParty'>
      | Field<Invoice, 'buyerCustomerParty'>
      | Field<Invoice, 'taxRepresentativeParty'>
      | Field<Letter, 'receiverParty'>
      | Field<Letter, 'senderParty'>;
    expectTypeOf<keyof Wrapped>().toEqualTypeOf<'party'>();
    expectTypeOf<keyof Field<Invoice, 'sellerSupplierParty'>>().toEqualTypeOf<'party' | 'accountingContact'>();
    expectTypeOf<Field<Field<Invoice, 'accountingCustomerParty'>, 'party'>>().toEqualTypeOf<Field<Field<Letter, 'receiverParty'>, 'party'>>();
  });

  it('FR-036 D-01: a flat party where the wrapper is expected does not compile', () => {
    const name = [{ name: 'Example Buyer' }];
    const wrapped: Invoice = { accountingCustomerParty: { party: { partyName: name } }, buyerCustomerParty: { party: { partyName: name } } };
    // @ts-expect-error the party fields sit inside `party`
    const flatCustomer: Invoice = { accountingCustomerParty: { partyName: name } };
    // @ts-expect-error the party fields sit inside `party`
    const flatReceiver: Letter = { receiverParty: { partyName: name } };
    expectTypeOf(wrapped).toEqualTypeOf<Invoice>();
    expectTypeOf(flatCustomer).toEqualTypeOf<Invoice>();
    expectTypeOf(flatReceiver).toEqualTypeOf<Letter>();
  });

  it('FR-036 D-01: accountingContact sits beside party on the seller supplier party', () => {
    const contact = { name: 'Example Contact', electronicMail: 'contact@example.com' };
    const beside: Invoice = { sellerSupplierParty: { party: { partyName: [{ name: 'Example Seller' }] }, accountingContact: contact } };
    // @ts-expect-error accountingContact is not a party field
    const inside: Invoice = { sellerSupplierParty: { party: { accountingContact: contact } } };
    expectTypeOf(beside).toEqualTypeOf<Invoice>();
    expectTypeOf(inside).toEqualTypeOf<Invoice>();
    expectTypeOf<Field<Field<Invoice, 'sellerSupplierParty'>, 'accountingContact'>>().toHaveProperty('electronicMail');
  });

  it('FR-036 D-01: payeeParty stays flat', () => {
    type Payee = Field<Invoice, 'payeeParty'>;
    expectTypeOf<Payee>().not.toHaveProperty('party');
    expectTypeOf<'partyName' | 'postalAddress' | 'contact' | 'partyIdentification' | 'partyLegalEntity' | 'partyTaxScheme'>().toExtend<keyof Payee>();
    const flat: Invoice = { payeeParty: { partyName: [{ name: 'Example Payee' }] } };
    expectTypeOf(flat).toEqualTypeOf<Invoice>();
  });

  it('FR-036: invoice type code, payment means, tax totals, monetary totals and billing references are typed', () => {
    expectTypeOf<Invoice['invoiceTypeCode']>().not.toBeAny();
    expectTypeOf<NonNullable<Invoice['invoiceTypeCode']>>().toExtend<string>();
    expectTypeOf<Invoice['paymentMeans']>().not.toBeAny();
    expectTypeOf<NonNullable<Invoice['paymentMeans']>>().toExtend<readonly object[]>();
    expectTypeOf<Field<Invoice, 'taxTotal'>>().not.toBeAny();
    expectTypeOf<Field<Invoice, 'legalMonetaryTotal'>>().not.toBeAny();
    expectTypeOf<Invoice['billingReference']>().not.toBeAny();
    expectTypeOf<NonNullable<Invoice['billingReference']>>().toExtend<readonly object[]>();
  });

  it('FR-036: attachments are additionalDocumentReference entries with an embedded binary object', () => {
    type Ref = Elem<Invoice['additionalDocumentReference']>;
    type Binary = Field<Field<Ref, 'attachment'>, 'embeddedDocumentBinaryObject'>;
    expectTypeOf<Ref>().not.toBeAny();
    expectTypeOf<Binary>().not.toBeAny();
    expectTypeOf<Binary['filename']>().toExtend<string | undefined>();
    expectTypeOf<Binary['mimeCode']>().toExtend<string | undefined>();
    expectTypeOf<Binary['value']>().toExtend<string | undefined>();
  });

  it('FR-031: an invoice document has an invoice body, a letter document a letter body', () => {
    expectTypeOf<InvoiceDocument['invoice']>().toEqualTypeOf<Invoice>();
    expectTypeOf<LetterDocument['letter']>().toEqualTypeOf<Letter>();
  });
});
