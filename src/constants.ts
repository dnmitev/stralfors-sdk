// Base URLs, endpoint paths and the closed value lists requests use (FR-035, FR-037).
// Value lists are the ones the API's rule trees name; the rules endpoint stays authoritative.

/** Base URL per environment; override per client with `baseUrl`. */
export const BASE_URLS: { readonly test: string; readonly prod: string } = Object.freeze({
  test: 'https://test.api.stralfors.com',
  prod: 'https://api.stralfors.com',
});

const OMNI = '/rest/outputmanagement/apiomni/v2';
const LOOKUP = '/rest/outputmanagement/channellookup/v1';
const TRACK = '/rest/outputmanagement/tracktrace/v1/document';
const omni = <T extends 'invoices' | 'letters'>(type: T) =>
  ({
    channels: `${OMNI}/${type}/channels`,
    rules: `${OMNI}/${type}/rules`,
    example: `${OMNI}/${type}/document`,
    validate: `${OMNI}/${type}/validate`,
    send: `${OMNI}/${type}/{test}`,
  }) as const;

/** Endpoint paths on the environment host; `{name}` marks a path parameter the SDK fills in. */
export const ENDPOINTS = Object.freeze({
  token: '/v1/oidc/token',
  omni: {
    apiInfo: `${OMNI}/apiinfo`,
    invoices: { ...omni('invoices'), templates: `${OMNI}/invoices/templates` },
    letters: { ...omni('letters'), layouts: `${OMNI}/letters/layouts` },
  },
  lookup: {
    start: `${LOOKUP}/lookup`,
    read: `${LOOKUP}/lookup/{correlationId}`,
    startExtended: `${LOOKUP}/extendedlookup`,
    readExtended: `${LOOKUP}/extendedlookup/{correlationId}`,
  },
  tracking: {
    search: `${TRACK}/documents`,
    history: `${TRACK}/{documentId}/documentinfohistory`,
  },
} as const);

/** Omni delivery channel names; case-sensitive in requests. */
export const OMNI_CHANNELS = Object.freeze([
  'Print', 'MinaMeddelanden', 'Kivra', 'Custom', 'PFP', 'eArchive', 'eInvoice', 'eBrev', 'eBrevWeMail', 'eMail',
  'eBoks', 'SMS', 'DynCom', 'EDI', 'WeMailNO', 'Digipost', 'Vipps', 'MobileInvoice', 'MobilePay', 'MobilePayID',
  'ValidationErrors', 'Avy', 'WPS', 'PhysicalMail', 'PaymentService', 'AvtaleGiro',
] as const);
/** An Omni channel name. */
export type OmniChannelName = (typeof OMNI_CHANNELS)[number];

/** Channel Lookup channel names. */
export const LOOKUP_CHANNELS = Object.freeze(['Kivra', 'Billo', 'eInvoiceB2C', 'eInvoiceB2B'] as const);
/** A Channel Lookup channel name. */
export type LookupChannel = (typeof LOOKUP_CHANNELS)[number];

// ponytail: the rule trees list more UNCL1001 codes than these; extend when a rule tree shows them.
/** Invoice type codes (UNCL1001 subset) seen in the API's rule trees; 380 invoice, 381 credit note. */
export const INVOICE_TYPE_CODES = Object.freeze(['71', '80', '81', '82', '83', '84', '102', '218', '219', '331', '380', '381', '382', '383', '386', '388'] as const);
/** An invoice type code from `INVOICE_TYPE_CODES`. */
export type InvoiceTypeCode = (typeof INVOICE_TYPE_CODES)[number];

/** UNCL1001 name and description of each code in `INVOICE_TYPE_CODES`. */
export const INVOICE_TYPE_CODE_INFO: Readonly<Record<InvoiceTypeCode, { readonly name: string; readonly description: string }>> = Object.freeze({
  '71': { name: 'Request for payment', description: 'Document/message issued by a creditor to a debtor to request payment of one or more invoices past due.' },
  '80': { name: 'Debit note related to goods or services', description: 'Debit information related to a transaction for goods or services to the relevant party.' },
  '81': { name: 'Credit note related to goods or services', description: 'Document message used to provide credit information related to a transaction for goods or services to the relevant party.' },
  '82': { name: 'Metered services invoice', description: 'Document/message claiming payment for the supply of metered services (e.g., gas, electricity, etc.) supplied to a fixed meter whose consumption is measured over a period of time.' },
  '83': { name: 'Credit note related to financial adjustments', description: 'Document message for providing credit information related to financial adjustments to the relevant party, e.g., bonuses.' },
  '84': { name: 'Debit note related to financial adjustments', description: 'Document/message for providing debit information related to financial adjustments to the relevant party.' },
  '102': { name: 'Tax notification', description: 'Used to specify that the message is a tax notification.' },
  '218': { name: 'Final payment request based on completion of work', description: 'The final payment request of a series of payment requests submitted upon completion of all the work.' },
  '219': { name: 'Payment request for completed units', description: 'A request for payment for completed units.' },
  '331': { name: 'Commercial invoice which includes a packing list', description: 'Commercial transaction (invoice) will include a packing list.' },
  '380': { name: 'Commercial invoice', description: 'Document/message claiming payment for goods or services supplied under conditions agreed between seller and buyer.' },
  '381': { name: 'Credit note', description: 'Document/message for providing credit information to the relevant party.' },
  '382': { name: 'Commission note', description: 'Document/message in which a seller specifies the amount of commission, the percentage of the invoice amount, or some other basis for the calculation of the commission to which a sales agent is entitled.' },
  '383': { name: 'Debit note', description: 'Document/message for providing debit information to the relevant party.' },
  '386': { name: 'Prepayment invoice', description: 'An invoice to pay amounts for goods and services in advance; these amounts will be subtracted from the final invoice.' },
  '388': { name: 'Tax invoice', description: 'An invoice for tax purposes.' },
});

/** Payment means codes (UNCL4461 subset) the API accepts. */
export const PAYMENT_MEANS_CODES = Object.freeze(['2', '3', '30', '31', '49', '59'] as const);
/** A payment means code from `PAYMENT_MEANS_CODES`. */
export type PaymentMeansCode = (typeof PAYMENT_MEANS_CODES)[number];

/** UNCL4461 name and description of each code in `PAYMENT_MEANS_CODES`. */
export const PAYMENT_MEANS_CODE_INFO: Readonly<Record<PaymentMeansCode, { readonly name: string; readonly description: string }>> = Object.freeze({
  '2': { name: 'Automated clearing house credit', description: 'A credit transaction made through the automated clearing house system.' },
  '3': { name: 'Automated clearing house debit', description: 'A debit transaction made through the automated clearing house system.' },
  '30': { name: 'Credit transfer', description: 'Payment by credit movement of funds from one account to another.' },
  '31': { name: 'Debit transfer', description: 'Payment by debit movement of funds from one account to another.' },
  '49': { name: 'Direct debit', description: "The amount is to be, or has been, directly debited to the customer's bank account." },
  '59': { name: 'SEPA direct debit', description: 'Direct debit inside the Single Euro Payment Area (SEPA) system.' },
});

/** Identifier scheme ids, by the field that takes them. */
export const SCHEME_IDS = Object.freeze({
  /** `payeeFinancialAccount.id.schemeId` */
  account: ['BBAN', 'IBAN', 'Domestic account'],
  /** `financialInstitution.id.schemeId` */
  financialInstitution: ['BIC'],
  /** `additionalDocumentReference[].id.schemeId` */
  documentReference: ['ANP', 'VN', 'ACD', 'IT', 'AVE', 'AVP'],
} as const);

/** Postal classes of the `eBrevWeMail` paper channel; `WeMailNO` has none. */
export const POSTAL_CLASSES = Object.freeze(['A', 'B', 'Q'] as const);

/** Template standard ids: 0 embedded PDF, 2 and 3 customer templates. */
export const TEMPLATE_STANDARD_IDS = Object.freeze([0, 2, 3] as const);

/**
 * Track & Trace status names known to the SDK; the API may report others.
 * `channelOutcome` (helpers entry point) tells whether a status means delivered, in progress, refused or failed.
 */
export const TRACKING_STATUSES = Object.freeze([
  'Registered', 'RegisteredInFile', 'Processing', 'Test', 'PrintFileCreated', 'ProductionFileCreated',
  'Delivered', 'VerifiedDelivered', 'Opened', 'PaymentRegistered', 'PaymentRejected', 'PaymentLinkOpened',
  'PaymentCancelled', 'PaymentOpened', 'ApprovedForPayment', 'Paid', 'FeedbackReceived',
  'Rejected', 'Cancelled', 'Deleted', 'Error', 'FileEmpty', 'ValidationFailed',
] as const);

/** API lifecycle states reported by API info; unknown values are kept as given. */
export const API_LIFECYCLE_STATES = Object.freeze(['active', 'deprecated', 'retired'] as const);
