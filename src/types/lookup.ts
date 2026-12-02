// Channel Lookup requests and answers (FR-017..FR-020, data-model.md Channel Lookup).
import type { LookupChannel } from '../constants.js';

/** Plain lookup: which of the candidates each channel can reach. */
export interface LookupRequest {
  /** 1 to 4 channels */
  channels: LookupChannel[];
  /** 1 to 1000 personal or organisation numbers, each 1 to 40 characters; sent in the body only */
  candidates: string[];
  /** sub-customers to look up under, when the client has them */
  subCustomers?: string[];
}

/** Answer of a lookup start; read the result with this id. */
export interface LookupStarted {
  /** UUID, any letter case */
  correlationId: string;
}

/**
 * Plain lookup result. `pending` means not ready or unknown id; the server does not tell them apart
 * (D-LOOKUP-PENDING-404). Only matched candidates are listed (D-LOOKUP-MATCHED-ONLY); use
 * `mapLookup` for one answer per candidate.
 */
export type LookupRead =
  | { state: 'pending' }
  | {
      state: 'done';
      customerId?: string | null;
      subCustomerId?: string | null;
      results: {
        channel: string;
        /** the input candidates the channel can reach, as the server spells them */
        matchedCandidates: string[];
        /** vendor sentence; empty or null means success (D-LOOKUP-NOT-CONFIGURED) */
        error: string | null;
      }[];
    };

/** Recipient data per channel; each field is optional and sent in the body only. */
export interface ExtendedLookupRecipients {
  /** Kivra: personal number */
  kivraRecipient: { ssn?: string };
  /** Billo: personal number */
  billoRecipient: { ssn?: string };
  /** consumer e-invoice: identity, address and contact data */
  einvoiceB2CRecipient: {
    ssn?: string;
    issuerOrgNumber?: string;
    customerReference?: string;
    eInvoiceAddress?: string;
    firstName?: string;
    lastName?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    countryCode?: string;
    zipCode?: string;
    emailAddress?: string;
    birthday?: string;
    phoneNumber?: string;
  };
  /** business e-invoice: participant id, document format and ISO 6523 scheme code */
  einvoiceB2BRecipient: { lookupId?: string; format?: string; iso6523Code?: string };
}

/** One extended lookup candidate: a reference id plus recipient data for at least one channel. */
export type ExtendedLookupCandidate = {
  /** caller's label, 1 to 100 characters, unique in the request; use a label, not a personal number */
  referenceId: string;
} & Partial<ExtendedLookupRecipients> &
  { [K in keyof ExtendedLookupRecipients]: Pick<ExtendedLookupRecipients, K> }[keyof ExtendedLookupRecipients];

/** Extended lookup: availability per candidate from richer recipient data. */
export interface ExtendedLookupRequest {
  /** 1 to 1000 candidates */
  candidates: ExtendedLookupCandidate[];
  /** sub-customers to look up under, when the client has them */
  subCustomers?: string[];
}

/**
 * Extended lookup result. `pending` means not ready or unknown id; the server answers both with
 * 400 "invalid lookup" (D-LOOKUP-EXTENDED-PENDING-400).
 */
export type ExtendedLookupRead =
  | { state: 'pending' }
  | {
      state: 'done';
      candidates: { referenceId: string; availableInChannels: string[]; notAvailableInChannels: string[] }[];
      /** a channel that failed for the whole lookup; `error` is vendor text */
      channelErrors: { channel: string; error: string }[];
    };

/** Failure reason of a channel; vendor sentences are never returned (FR-019). */
export type LookupFailReason = 'not_configured' | 'error';

/** One channel of a mapped plain lookup: a boolean per input candidate, in input order, or a failure. */
export type LookupChannelResult = { channel: string; available: boolean[] } | { channel: string; failed: true; reason: LookupFailReason };

/** A mapped extended lookup. A failed channel is listed once in `failedChannels`, not per candidate. */
export interface ExtendedLookupResult {
  /** `missing` marks a reference id the server did not answer */
  results: { referenceId: string; available: string[]; notAvailable: string[]; missing?: true }[];
  /** channels that failed for the whole lookup, each once */
  failedChannels: { channel: string; reason: LookupFailReason }[];
}
