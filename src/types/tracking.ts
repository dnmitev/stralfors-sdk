// Track & Trace queries and raw answers (FR-021, FR-023, data-model.md Track & Trace).
// Raw answers are returned as received and can contain recipient data.

/** Optional paging and channel filter of a search. */
export interface TrackPaging {
  /** id of the last document of the previous page */
  lastDocumentId?: string;
  /** Track & Trace channel id */
  channelId?: number;
}

/** A search by exactly one of invoice number, external document reference or document id (FR-031). */
export type TrackQuery = TrackPaging &
  (
    | { invoiceNumber: string; extDocumentId?: never; documentId?: never }
    | { extDocumentId: string; invoiceNumber?: never; documentId?: never }
    | { documentId: string; invoiceNumber?: never; extDocumentId?: never }
  );

/** A status comment of a channel; `comment` is free text that may hold recipient data. */
export interface TrackStatusComment {
  status?: string;
  dateTime?: string;
  comment?: string;
  [key: string]: unknown;
}

/** A channel of a tracked document; names are the tracking vocabulary (D-TT-CHANNEL-NAMES). */
export interface TrackedChannelRaw {
  channelId: number;
  channelName: string;
  status: string;
  statusComments?: TrackStatusComment[] | null;
  /** when the channel delivered, as received */
  deliveryTime?: string | null;
  /** page count of the channel's document */
  pages?: number;
  [key: string]: unknown;
}

/** A tracked document as received; may hold recipient data and fields added later (FR-023). */
export interface TrackedDocumentRaw {
  documentId: string;
  extDocumentId?: string | null;
  invoiceNumber?: string | null;
  /** time of the last change, as received; tells a resent invoice's newest document (D-TT-RESEND-NEW-DOCUMENT) */
  lastChange?: string | null;
  /** id of the file the document came in */
  fileId?: number;
  /** the API's document key id */
  documentKeyId?: number;
  /** in channel order; the last channel is the latest attempt (D-TT-FALLBACK-LAST-WINS) */
  channels: TrackedChannelRaw[];
  [key: string]: unknown;
}

/** One page of search results; several documents may share an invoice number (Story 6 #5). */
export interface TrackPage {
  /** empty when nothing matched (D-TT-NULL-DOCUMENTS) */
  documents: TrackedDocumentRaw[];
  /** true on the last page */
  lastDocuments: boolean;
  [key: string]: unknown;
}

/** A document's history as received; messages are free text that may hold recipient data (FR-023). */
export interface DocumentHistory {
  status?: string;
  channels?: {
    channelId?: number;
    channelName?: string;
    status?: string;
    deliveryDocuments?: {
      deliveryDocumentId?: string;
      statusHistory?: { dateTime?: string; message?: string; [key: string]: unknown }[];
      [key: string]: unknown;
    }[];
    [key: string]: unknown;
  }[];
  [key: string]: unknown;
}
