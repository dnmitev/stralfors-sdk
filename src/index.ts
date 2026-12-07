// Replaced by the package.json version at build time (tsup `define`); absent when src runs directly.
declare const STRALFORS_SDK_VERSION: string | undefined;

/** Version of this SDK package (semver), taken from package.json at build time. */
export const VERSION: string = typeof STRALFORS_SDK_VERSION === 'string' ? STRALFORS_SDK_VERSION : '0.0.0-dev';

export { createClient, type StralforsClient } from './client.js';
export type { CallOptions, ClientOptions, RequestEvent } from './config.js';
export {
  API_LIFECYCLE_STATES,
  BASE_URLS,
  CATALOG_DIRECTORIES,
  CATALOG_DIRECTORY_INFO,
  CATALOG_DOCUMENT_TYPES,
  CATALOG_SCHEME_CODE_INFO,
  CATALOG_SCHEME_CODES,
  ENDPOINTS,
  INVOICE_TYPE_CODE_INFO,
  INVOICE_TYPE_CODES,
  LOOKUP_CHANNELS,
  OMNI_CHANNELS,
  PAYMENT_MEANS_CODE_INFO,
  PAYMENT_MEANS_CODES,
  POSTAL_CLASSES,
  SCHEME_IDS,
  TEMPLATE_STANDARD_IDS,
  TRACKING_STATUSES,
  type CatalogDirectory,
  type CatalogDocumentType,
  type CatalogSchemeCode,
  type InvoiceTypeCode,
  type LookupChannel,
  type OmniChannelName,
  type PaymentMeansCode,
} from './constants.js';
export type { Credentials, PemSource } from './credentials.js';
export {
  ERROR_KINDS,
  StralforsError,
  isStralforsError,
  type StralforsErrorBase,
  type StralforsErrorConstructor,
  type StralforsErrorDetails,
  type StralforsErrorInit,
  type StralforsErrorKind,
  type Violation,
} from './errors/error.js';
/** EDI Catalog operations: `client.catalog`. */
export type { CatalogApi } from './catalog/api.js';
export type { LookupApi } from './lookup/api.js';
export type {
  ExtendedLookupCandidate,
  ExtendedLookupRead,
  ExtendedLookupRecipients,
  ExtendedLookupRequest,
  LookupRead,
  LookupRequest,
  LookupStarted,
} from './types/lookup.js';
export type { OmniDocumentApi, StandardIdKey } from './omni/documents.js';
export type { RuleNode, RulesResponse } from './types/rules.js';
export type { CatalogAddressQuery, CatalogOrganizationQuery, CatalogQueryBase, CatalogRoute, InfolinkRoute, RouteSelection } from './types/catalog.js';
export type { TrackingApi } from './tracking/api.js';
export type { DocumentHistory, TrackedChannelRaw, TrackedDocumentRaw, TrackPage, TrackPaging, TrackQuery, TrackStatusComment } from './types/tracking.js';
export type {
  AdditionalDocumentReference,
  Address,
  AllowanceCharge,
  Amount,
  ApiInfo,
  ApiLifecycle,
  Attachment,
  AttachmentDigest,
  ChannelList,
  ChannelMetadata,
  Contact,
  CustomMetadata,
  DocumentHeader,
  DocumentType,
  EmailMetadata,
  EmbeddedDocumentBinaryObject,
  Enclosures,
  IdRef,
  Invoice,
  InvoiceDocument,
  InvoiceLine,
  InvoiceTemplate,
  IsoDate,
  Item,
  KivraMetadata,
  LegalMonetaryTotal,
  Letter,
  LetterDocument,
  LetterLayout,
  MeterReading,
  Party,
  PartyItem,
  PartyLegalEntity,
  PartyTaxScheme,
  PayeeParty,
  PaymentMeans,
  PaymentTerms,
  Period,
  Quantity,
  SchemeId,
  SellerSupplierParty,
  SendReceipt,
  SendRequest,
  TaxCategory,
  TaxTotal,
  TemplateParameter,
  ValidateResult,
} from './types/omni.js';
