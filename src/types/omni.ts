// Hand-written public types of API Omni (FR-005, FR-011, FR-036, FR-037, research R8, R14).
import type { OmniChannelName } from '../constants.js';

/** Document type of the Omni endpoints (R14). */
export type DocumentType = 'invoices' | 'letters';

/** API lifecycle state from API info; unknown states are kept as given (FR-037). */
export type ApiLifecycle = 'active' | 'deprecated' | 'retired' | (string & {});

/** API info, the health and lifecycle signal of API Omni (research R15). */
export interface ApiInfo {
  name?: string | undefined;
  version?: string | undefined;
  status?: ApiLifecycle | undefined;
  description?: string | undefined;
  contact?: { name?: string | undefined; email?: string | undefined; url?: string | undefined } | undefined;
  documentation?: string | undefined;
}

/** Channels of the client (no agreement id) or of one agreement; names outside the known set are in `unknown` (FR-011). */
export interface ChannelList {
  /** `client`: the client-wide catalogue, wider than any agreement; `agreement`: what one agreement may use (D-OMNI-CHANNELS-SCOPE) */
  scope: 'client' | 'agreement';
  /** known channel names, exact casing (D-OMNI-CHANNEL-CASING) */
  channels: OmniChannelName[];
  /** names the SDK does not know, as given */
  unknown: string[];
}

/** An invoice template; unknown fields are kept. */
export interface InvoiceTemplate {
  standardId?: number | undefined;
  type?: { name?: string | undefined; value?: number | undefined } | undefined;
}

// ponytail: layouts are assumed to have the template shape until the live check reads one (R14).
/** A letter layout; unknown fields are kept. */
export type LetterLayout = InvoiceTemplate;

/** A calendar date, `YYYY-MM-DD` (checked before validate and send, FR-008). */
export type IsoDate = string;

/**
 * Template choice of a document: a standard template or a customer template, not both.
 * `layoutId` applies to letters.
 */
export type TemplateParameter = {
  logotype?: string;
  layoutId?: number;
  invoiceHeaderText?: string;
  headerTextDescription?: string;
} & ({ standardId?: 0 | 2 | 3; customId?: never } | { customId: string; standardId?: never });

/** An identifier with its scheme, for example an organisation number or an account. */
export interface SchemeId {
  schemeId?: string;
  value?: string;
}

/** A plain identifier. */
export interface IdRef {
  id?: string;
}

/** A monetary amount. */
export interface Amount {
  value?: number;
  currencyId?: string;
}

/** A quantity with its unit code. */
export interface Quantity {
  value?: number;
  unitCode?: string;
}

/** A postal address. */
export interface Address {
  id?: string;
  streetName?: string;
  additionalStreetName?: string;
  postbox?: string;
  postalZone?: string;
  cityName?: string;
  country?: { identificationCode?: string };
  addressLine?: { line?: string[] };
}

/** A contact person or desk. */
export interface Contact {
  name?: string;
  telephone?: string;
  telefax?: string;
  electronicMail?: string;
}

/** Legal registration of a party. */
export interface PartyLegalEntity {
  companyId?: SchemeId;
  registrationName?: string;
  registrationAddress?: { cityName?: string; country?: { identificationCode?: string } };
  exemptionReason?: string;
}

/** Tax registration of a party. */
export interface PartyTaxScheme {
  companyId?: SchemeId;
  taxScheme?: IdRef;
}

/** A party of an invoice or a letter. */
export interface Party {
  endpointId?: SchemeId;
  partyIdentification?: { id?: SchemeId }[];
  partyName?: { name?: string }[];
  postalAddress?: Address;
  partyTaxScheme?: PartyTaxScheme;
  partyLegalEntity?: PartyLegalEntity;
  contact?: Contact;
}

/** A party wrapped in `party`, as the API nests it (UBL). */
export interface PartyItem {
  party: Party;
}

/** The seller party: the wrapped party plus its accounting contact beside it. */
export interface SellerSupplierParty extends PartyItem {
  accountingContact?: Contact;
}

/** The payee when it differs from the supplier; flat, not wrapped in `party`. */
export interface PayeeParty {
  partyIdentification?: { id?: SchemeId };
  partyName?: { name?: string }[];
  postalAddress?: Address;
  partyTaxScheme?: PartyTaxScheme;
  partyLegalEntity?: PartyLegalEntity;
  contact?: Contact;
}

/** A start and end date or time. */
export interface Period {
  startDate?: IsoDate;
  startTime?: string;
  endDate?: IsoDate;
  endTime?: string;
}

/** Embedded file content; `pdfAttachment` builds one from bytes. */
export interface EmbeddedDocumentBinaryObject {
  filename?: string;
  mimeCode?: string;
  /** base64 content */
  value?: string;
}

/** An attachment: embedded content or an external reference. */
export interface Attachment {
  embeddedDocumentBinaryObject?: EmbeddedDocumentBinaryObject;
  externalReference?: { uRI?: string };
}

/** A referenced or attached document. */
export interface AdditionalDocumentReference {
  id?: SchemeId;
  documentType?: string;
  attachment?: Attachment;
}

/** A tax category with its rate. */
export interface TaxCategory {
  id?: string;
  percent?: number;
  taxExemptionReason?: string;
  taxScheme?: IdRef;
}

/** An allowance (discount) or a charge. */
export interface AllowanceCharge {
  chargeIndicator?: boolean;
  allowanceChargeReasonCode?: string;
  allowanceChargeReason?: string;
  multiplierFactorNumeric?: string;
  amount?: Amount;
  baseAmount?: Amount;
  taxCategory?: TaxCategory;
}

/** Tax total with its subtotals per category. */
export interface TaxTotal {
  taxAmount?: Amount;
  roundingAmount?: Amount;
  taxSubtotal?: {
    taxableAmount?: Amount;
    taxAmount?: Amount;
    transactionCurrencyTaxAmount?: Amount;
    taxCategory?: TaxCategory;
  }[];
}

/** Document-level monetary totals. */
export interface LegalMonetaryTotal {
  lineExtensionAmount?: Amount;
  taxExclusiveAmount?: Amount;
  taxInclusiveAmount?: Amount;
  allowanceTotalAmount?: Amount;
  chargeTotalAmount?: Amount;
  prepaidAmount?: Amount;
  payableRoundingAmount?: Amount;
  payableAmount?: Amount;
  minimumAmount?: Amount;
}

/** How the invoice is paid; codes in `PAYMENT_MEANS_CODES`. */
export interface PaymentMeans {
  paymentMeansCode?: string;
  paymentDueDate?: IsoDate;
  paymentId?: string;
  payeeFinancialAccount?: {
    /** scheme ids in `SCHEME_IDS.account` */
    id?: SchemeId;
    accountHolderName?: string[];
    financialInstitutionBranch?: {
      name?: string;
      /** scheme ids in `SCHEME_IDS.financialInstitution` */
      financialInstitution?: { id?: SchemeId };
    };
  };
}

/** Payment terms. */
export interface PaymentTerms {
  note?: string;
  penaltySurchargePercent?: number;
  penaltyAmount?: string;
  collectionFeeAmount?: string;
}

/** A meter reading of a consumption point. */
export interface MeterReading {
  previousMeterReadingDate?: IsoDate;
  previousMeterQuantity?: Quantity;
  latestMeterReadingDate?: IsoDate;
  latestMeterQuantity?: Quantity;
  deliveredQuantity?: Quantity;
  estimatedConsumedQuantity?: Quantity;
}

/** The item of an invoice line. */
export interface Item {
  name?: string;
  description?: string;
  buyersItemIdentification?: IdRef;
  sellersItemIdentification?: IdRef;
  standardItemIdentification?: { id?: SchemeId };
  classifiedTaxCategory?: TaxCategory;
  additionalItemProperty?: { name?: string; value?: string }[];
  manufacturorParty?: { name?: { name?: string }; legalInformation?: PartyLegalEntity };
}

/** One invoice line. */
export interface InvoiceLine {
  id?: number;
  note?: { value?: string; qualifier?: string };
  invoicedQuantity?: Quantity;
  lineExtensionAmount?: Amount;
  taxExclusiveAmount?: Amount;
  taxInclusiveAmount?: Amount;
  accountingCost?: number;
  creditReasonCode?: string;
  item?: Item;
  price?: {
    priceAmount?: Amount;
    baseQuantity?: Quantity;
    priceTypeCode?: string;
    priceType?: string;
    priceChangeReason?: string;
  };
  consumptionPoint?: { id?: SchemeId; description?: string; utilityMeter?: { meterReading?: MeterReading } }[];
  meter?: { meterReading?: MeterReading };
  invoicePeriod?: Period;
  deliveryPeriod?: Period;
  orderLineReference?: { lineId?: string; orderReference?: IdRef };
  despatchLineReference?: { lineId?: string; documentReference?: { id?: SchemeId } };
  documentReference?: { id?: SchemeId }[];
  originatorParty?: { partyIdentification?: { id?: SchemeId }; partyName?: { name?: string }; postalAddress?: Address };
  delivery?: { actualDeliveryDate?: IsoDate; actualDeliveryTime?: string };
  allowanceCharge?: AllowanceCharge[];
  taxTotal?: TaxTotal[];
}

/** Paper-channel enclosures. */
export interface Enclosures {
  enclosure1?: boolean;
  enclosure2?: boolean;
  enclosure3?: boolean;
  enclosure4?: boolean;
}

/** E-mail channel settings. */
export interface EmailMetadata {
  subject?: string;
  deliveryDue?: string;
  useLayoutAsAttachment?: boolean;
  emailBody?: string;
  emailSignatureText?: string;
  emailSignatureFileName?: string;
  template?: { standardId?: number };
}

/** Kivra channel settings. */
export interface KivraMetadata {
  subject?: string;
  payable?: boolean;
  deliveryDue?: string;
  retain?: boolean;
  swishAlias?: string;
  multiplePaymentOptions?: {
    amount?: number;
    title?: string;
    reference?: string;
    dueDate?: string;
    description?: string;
    iconId?: string;
  }[];
  booking?: { title?: string; startTime?: string; endTime?: string; location?: string; description?: string; infoURL?: string };
  inviteResearch?: { surveyName?: string; vatNumber?: string; expiresAt?: string; description?: string; uri?: string; title?: string };
}

/** Custom channel settings. */
export interface CustomMetadata {
  purpose?: string;
}

/**
 * Per-channel settings. Keys are the API's metadata keys, which start lowercase and differ from
 * the channel names (`kivra` for the `Kivra` channel). Invoices take `eBrevWeMail` to `edi`;
 * letters take `physicalMail`, `minaMeddelanden`, `eMail`, `kivra` and `custom`.
 */
export interface ChannelMetadata {
  eBrevWeMail?: { deliveryDue?: string; enclosure?: Enclosures; color?: boolean; duplex?: boolean; /** `POSTAL_CLASSES` */ postalClass?: string };
  weMailNO?: { deliveryDue?: string; color?: boolean };
  eMail?: EmailMetadata;
  eInvoice?: {
    deliveryDue?: string;
    coAdress?: string;
    stralforsBankAgreement?: boolean;
    additionalLookupParameters?: {
      firstName?: string;
      lastName?: string;
      eInvoiceAddress?: string;
      birthdate?: string;
      telephone?: string;
      electronicMail?: string;
      additionalStreetName?: string;
      postalZone?: string;
    };
  };
  kivra?: KivraMetadata;
  digipost?: {
    deliveryDue?: string;
    digipostAddress?: string;
    subject?: string;
    clientReference?: string;
    debtCollection?: { deadline?: string; buttonText?: string; description?: string; targetUrl?: string };
  };
  custom?: CustomMetadata;
  sms?: { deliveryDue?: string; message?: string };
  edi?: { senderEdiAddressId?: SchemeId };
  physicalMail?: {
    deliveryDue?: string;
    printLocation?: string;
    color?: boolean;
    duplex?: boolean;
    /** `POSTAL_CLASSES` */
    postalClass?: string;
    distributor?: string;
    enclosure?: Enclosures;
    printReference?: string;
    coEnvelopingId?: string;
    printInstructions?: string;
  };
  minaMeddelanden?: {
    contentType?: string;
    recipient?: string;
    subject?: string;
    messageBody?: string;
    attachmentFileName?: string;
    language?: string;
    deliveryDue?: string;
    invoiceInfo?: { dueDate?: string; totalAmount?: Amount; paymentMethod?: string; account?: string; paymentReference?: string };
    supportInfo?: { text?: string; URL?: string; phoneNumber?: string; emailAddress?: string };
  };
}

// ponytail: one header type for both document types (the read types pin it); the channel metadata
// and template keys each document type accepts are named in their doc comments, not enforced.
// Split into InvoiceHeader and LetterHeader once live:check shows letters refusing an invoice-only key.
/** Document header shared by invoices and letters. */
export interface DocumentHeader {
  /** `YYYY-MM-DDTHH:mm:ssZ`, no milliseconds, no offset (D-OMNI-TIMESTAMP) */
  timeStamp?: string;
  /** channels in order of preference; exact casing, the agreement decides validity (D-OMNI-CHANNEL-CASING) */
  channelPriority?: OmniChannelName[];
  templateParameter?: TemplateParameter;
  channelMetadata?: ChannelMetadata;
  /** Track & Trace reference; `externalDocId` matches `^[a-zA-Z0-9-_.]+$` */
  sTT?: { externalDocId?: string };
  /** unique keys matching `^[a-zA-Z0-9_]+$` */
  customData?: { key: string; value: string }[];
  internalCustomer?: { internalCustomerNr?: string; customerName?: string };
  subCustomer?: { subcustomerNr?: string; subcustomerName?: string };
}

/** Invoice body. */
export interface Invoice {
  id?: string;
  issueDate?: IsoDate;
  /** `INVOICE_TYPE_CODES` */
  invoiceTypeCode?: string;
  invoiceContentTypeCode?: string;
  note?: string;
  taxPointDate?: IsoDate;
  documentCurrencyCode?: string;
  taxCurrencyCode?: string;
  accountingCost?: string;
  buyerReference?: string;
  invoicePeriod?: Period;
  orderReference?: IdRef;
  billingReference?: { invoiceDocumentReference?: IdRef }[];
  despatchDocumentReference?: { id?: string; documentType?: string };
  contractDocumentReference?: IdRef;
  additionalDocumentReference?: AdditionalDocumentReference[];
  projectReference?: IdRef;
  accountingSupplierParty?: PartyItem;
  accountingCustomerParty?: PartyItem;
  payeeParty?: PayeeParty;
  buyerCustomerParty?: PartyItem;
  sellerSupplierParty?: SellerSupplierParty;
  taxRepresentativeParty?: PartyItem;
  delivery?: { actualDeliveryDate?: IsoDate; actualDeliveryTime?: string; deliveryAddress?: Address; deliveryParty?: { partyName?: { name?: string } } };
  deliveryTerms?: { specialTerms?: string[] };
  paymentMeans?: PaymentMeans[];
  paymentTerms?: PaymentTerms;
  allowanceCharge?: AllowanceCharge[];
  taxExchangeRate?: { sourceCurrencyCode?: string; targetCurrencyCode?: string; calculationRate?: number; date?: IsoDate };
  taxTotal?: TaxTotal[];
  legalMonetaryTotal?: LegalMonetaryTotal;
  invoiceLine?: InvoiceLine[];
}

/** Letter body (invoice-observed behaviour assumed, R14). */
export interface Letter {
  id?: string;
  issueDate?: IsoDate;
  /** spelled with a capital T by the API */
  TypeCode?: string;
  additionalReference?: AdditionalDocumentReference[];
  projectReference?: IdRef;
  receiverParty?: PartyItem;
  senderParty?: PartyItem;
}

/** An invoice document: header and invoice body. */
export interface InvoiceDocument {
  documentHeader: DocumentHeader;
  invoice: Invoice;
}

/** A letter document: header and letter body. */
export interface LetterDocument {
  documentHeader: DocumentHeader;
  letter: Letter;
}

/** Request of validate and send (FR-008, FR-031). */
export interface SendRequest<D> {
  /** agreement id, a UUID (D-OMNI-MISSING-ACTION-ID) */
  actionId: string;
  /** 10 to 50 characters; validate replaces it with a throw-away id (FR-007) */
  consignmentId: string;
  document: D;
}

/** Result of a validate dry run (FR-007). */
export interface ValidateResult {
  ok: true;
  /** the throw-away consignment id validate sent instead of the caller's */
  consignmentIdUsed: string;
  guid?: string | undefined;
  /** the API's dry-run flag; always `true` on PROD (FR-006) */
  isTest?: boolean | undefined;
  /** the document as the API read it */
  document?: object | undefined;
}

/** SHA-256 and decoded size of one embedded attachment, as sent (FR-009, research R19). */
export interface AttachmentDigest {
  filename: string;
  /** lowercase hex */
  sha256: string;
  /** decoded bytes */
  size: number;
}

/** Result of an accepted send (FR-009). The API answers without an id (D-OMNI-SEND-NO-ID). */
export interface SendReceipt {
  status: 'accepted';
  consignmentId: string;
  /** `documentHeader.sTT.externalDocId` of the request, the Track & Trace reference */
  externalDocId?: string | undefined;
  /** every embedded attachment of the body, in document order */
  attachments: AttachmentDigest[];
}
