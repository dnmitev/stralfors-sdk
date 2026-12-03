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

/** Payment means codes the API accepts. */
export const PAYMENT_MEANS_CODES = Object.freeze(['2', '3', '30', '31', '49', '59'] as const);

/** Identifier scheme ids, by the field that takes them. */
export const SCHEME_IDS = Object.freeze({
  /** `payeeFinancialAccount.id.schemeId` */
  account: ['BBAN', 'IBAN', 'Domestic account'],
  /** `financialInstitution.id.schemeId` */
  financialInstitution: ['BIC'],
  /** `additionalDocumentReference[].id.schemeId` */
  documentReference: ['ANP', 'VN', 'ACD', 'IT', 'AVE', 'AVP'],
} as const);

/** Postal classes of the Swedish paper channel. */
export const POSTAL_CLASSES = Object.freeze(['A', 'B', 'Q'] as const);

/** Template standard ids: 0 embedded PDF, 2 and 3 customer templates. */
export const TEMPLATE_STANDARD_IDS = Object.freeze([0, 2, 3] as const);

/** Track & Trace status names known to the SDK; the API may report others. */
export const TRACKING_STATUSES = Object.freeze([
  'Registered', 'RegisteredInFile', 'Processing', 'Test', 'PrintFileCreated', 'ProductionFileCreated',
  'Delivered', 'VerifiedDelivered', 'Opened', 'PaymentRegistered', 'PaymentRejected', 'PaymentLinkOpened',
  'PaymentCancelled', 'PaymentOpened', 'ApprovedForPayment', 'Paid', 'FeedbackReceived',
  'Rejected', 'Cancelled', 'Deleted', 'Error', 'FileEmpty', 'ValidationFailed',
] as const);

/** API lifecycle states reported by API info; unknown values are kept as given. */
export const API_LIFECYCLE_STATES = Object.freeze(['active', 'deprecated', 'retired'] as const);
