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
  type?: { name?: string | undefined } | undefined;
}

// ponytail: layouts are assumed to have the template shape until the live check reads one (R14).
/** A letter layout; unknown fields are kept. */
export type LetterLayout = InvoiceTemplate;

/** Template choice of a document: a standard template or a customer template, not both. */
export type TemplateParameter = { logotype?: string } & (
  | { standardId?: 0 | 2 | 3; customId?: never }
  | { customId: string; standardId?: never }
);

// ponytail: header and bodies name the fields the SDK checks; other v2 fields pass through the
// index signature untyped. Type them out (FR-036) as the checks and helpers reach them.
/** Document header shared by invoices and letters. */
export interface DocumentHeader {
  /** `YYYY-MM-DDTHH:mm:ssZ`, no milliseconds, no offset (D-OMNI-TIMESTAMP) */
  timeStamp?: string;
  /** channels in order of preference; exact casing, the agreement decides validity (D-OMNI-CHANNEL-CASING) */
  channelPriority?: OmniChannelName[];
  templateParameter?: TemplateParameter;
  /** per-channel settings, keyed by channel name */
  channelMetadata?: Partial<Record<OmniChannelName, Record<string, unknown>>>;
  /** Track & Trace reference; `externalDocId` matches `^[a-zA-Z0-9-_.]+$` */
  sTT?: { externalDocId?: string };
  /** unique keys matching `^[a-zA-Z0-9_]+$` */
  customData?: { key: string; value: string }[];
  [field: string]: unknown;
}

/** Invoice body. Date fields are `YYYY-MM-DD`. */
export interface Invoice {
  invoiceTypeCode?: string;
  issueDate?: string;
  [field: string]: unknown;
}

/** Letter body (invoice-observed behaviour assumed, R14). */
export interface Letter {
  [field: string]: unknown;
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
