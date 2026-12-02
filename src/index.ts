/** Version of this SDK package (semver). */
export const VERSION: string = '0.0.0';

export { createClient, type StralforsClient } from './client.js';
export type { CallOptions, ClientOptions, RequestEvent } from './config.js';
export {
  API_LIFECYCLE_STATES,
  BASE_URLS,
  ENDPOINTS,
  INVOICE_TYPE_CODES,
  LOOKUP_CHANNELS,
  OMNI_CHANNELS,
  PAYMENT_MEANS_CODES,
  POSTAL_CLASSES,
  SCHEME_IDS,
  TEMPLATE_STANDARD_IDS,
  TRACKING_STATUSES,
  type LookupChannel,
  type OmniChannelName,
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
export type { OmniDocumentApi } from './omni/documents.js';
export type {
  ApiInfo,
  ApiLifecycle,
  ChannelList,
  DocumentHeader,
  DocumentType,
  Invoice,
  InvoiceDocument,
  InvoiceTemplate,
  Letter,
  LetterDocument,
  LetterLayout,
  TemplateParameter,
} from './types/omni.js';
