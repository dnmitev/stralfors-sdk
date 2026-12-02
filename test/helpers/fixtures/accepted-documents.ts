// Synthetic documents the recorded server behaviour accepts: one invoice and one letter per Omni
// channel (SC-003). Values are placeholders; names use non-ASCII letters on purpose, because the
// server's pattern dialect accepts them where a plain JavaScript match would not.
import { OMNI_CHANNELS, type DocumentHeader, type InvoiceDocument, type LetterDocument, type OmniChannelName } from '../../../src/index.ts';

const PDF = Buffer.from('%PDF-1.4 synthetic').toString('base64');

const header = (channel: OmniChannelName, n: number): DocumentHeader => ({
  timeStamp: '2026-05-30T10:00:00Z',
  channelPriority: [channel],
  templateParameter: { standardId: 0 },
  sTT: { externalDocId: `ext-${n}.${channel}` },
  customData: [{ key: 'ref_1', value: 'alpha' }, { key: 'ref_2', value: 'beta' }],
  internalCustomer: { internalCustomerNr: '1000', customerName: 'Åsa Öberg' },
});

const invoice = (channel: OmniChannelName, n: number): InvoiceDocument => ({
  documentHeader: header(channel, n),
  invoice: {
    id: `INV-${1000 + n}`,
    issueDate: '2026-05-30',
    invoiceTypeCode: '380',
    note: 'Synthetic invoice',
    invoicePeriod: { startDate: '2026-05-01', endDate: '2026-05-31' },
    paymentMeans: [{ paymentMeansCode: '30', paymentId: '1234567890', paymentDueDate: '2026-06-30' }],
    legalMonetaryTotal: { payableAmount: { value: 125.5, currencyId: 'SEK' } },
    accountingCustomerParty: {
      party: {
        partyName: [{ name: 'Example Buyer' }],
        postalAddress: { postalZone: '11122', cityName: 'Malmö' },
      },
    },
    additionalDocumentReference: [{ attachment: { embeddedDocumentBinaryObject: { filename: 'invoice.pdf', mimeCode: 'application/pdf', value: PDF } } }],
    invoiceLine: [
      { id: 1, item: { name: 'Synthetic item' } },
      { id: 2, item: { name: 'Second item' } },
    ],
  },
});

const letter = (channel: OmniChannelName, n: number): LetterDocument => ({
  documentHeader: header(channel, n),
  letter: {
    id: `LTR-${1000 + n}`,
    issueDate: '2026-05-30',
    TypeCode: 'LTR',
    receiverParty: { party: { partyName: [{ name: 'Example Receiver' }], postalAddress: { postalZone: '11122', cityName: 'Göteborg' } } },
    additionalReference: [{ attachment: { embeddedDocumentBinaryObject: { filename: 'letter.pdf', mimeCode: 'application/pdf', value: PDF } } }],
  },
});

export interface AcceptedDocument {
  type: 'invoices' | 'letters';
  channel: OmniChannelName;
  document: InvoiceDocument | LetterDocument;
}

export const ACCEPTED_DOCUMENTS: readonly AcceptedDocument[] = OMNI_CHANNELS.flatMap((channel, n) => [
  { type: 'invoices' as const, channel, document: invoice(channel, n) },
  { type: 'letters' as const, channel, document: letter(channel, n) },
]);
