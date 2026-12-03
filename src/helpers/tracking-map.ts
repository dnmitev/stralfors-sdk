// Track & Trace outcome helpers (FR-022, FR-023). Output is built by picking allowed fields only, so
// a field the server adds later cannot leak recipient data.
// Adapted from the stralforsmcp project (Apache-2.0), src/stralfors/tracking.ts.
import type { TrackedDocumentRaw } from '../types/tracking.js';

/** Outcome of a channel or a document. */
export type Outcome = 'delivered' | 'in_progress' | 'refused' | 'failed' | 'unknown';

/** A tracked document reduced to its outcome; free text and recipient data are never copied. */
export interface TrackedDocument {
  /** the API's document id */
  documentId?: string;
  /** the last channel's outcome (D-TT-FALLBACK-LAST-WINS); `unknown` without channels */
  outcome: Outcome;
  /** channels in the order received */
  channels: {
    /** channel id as received */
    channelId: number;
    /** tracking vocabulary, passed through (D-TT-CHANNEL-NAMES) */
    channelName: string;
    /** the status as received when it is a known name or a single word, else `'other'` (Story 6 #7) */
    status?: string;
    /** outcome of this channel */
    outcome: Outcome;
  }[];
}

// D-TT-STATUS-VOCABULARIES: keys are lower case without whitespace.
const EXACT = new Map<string, Outcome>();
const add = (o: Outcome, names: string[]) => names.forEach((n) => EXACT.set(n.toLowerCase(), o));
add('delivered', ['Delivered', 'VerifiedDelivered', 'Opened', 'FeedbackReceived', 'PaymentRegistered', 'PaymentRejected', 'PaymentLinkOpened', 'PaymentCancelled', 'PaymentOpened', 'ApprovedForPayment', 'Paid']);
add('refused', ['Rejected']);
add('failed', ['Cancelled', 'Deleted', 'Error', 'FileEmpty', 'ValidationFailed']);
add('in_progress', ['Registered', 'RegisteredInFile', 'Processing', 'Test', 'PrintFileCreated', 'ProductionFileCreated']);
// Sign-order, print, enveloping, reprint and post-processing states come in variants; a prefix names the family.
const PREFIX: [string, Outcome][] = [['signorder', 'delivered'], ['printing', 'in_progress'], ['enveloping', 'in_progress'], ['reprints', 'in_progress'], ['postprocessing', 'in_progress']];

const norm = (status: string) => status.replace(/\s/g, '').toLowerCase();

/** Classifies a channel status, ignoring case and whitespace; unknown names are `unknown` (FR-022). */
export function channelOutcome(status: string): Outcome {
  const s = norm(status);
  return EXACT.get(s) ?? PREFIX.find(([p]) => s.startsWith(p))?.[1] ?? 'unknown';
}

// Story 6 #7: a status may be free text holding recipient data. Kept as received only when it is a
// single word of letters (every known status name is one, so no separate known-name check, FR-022);
// anything else is shown as 'other'.
const safeStatus = (status: string) => (/^[A-Za-z]{1,64}$/.test(status) ? status : 'other');

/** Maps a raw tracked document to its outcome from an allow-list of fields (FR-023). */
export function trackedDocument(raw: TrackedDocumentRaw): TrackedDocument {
  const channels = raw.channels.map(({ channelId, channelName, status }) => ({ channelId, channelName, status: safeStatus(status), outcome: channelOutcome(status) }));
  // D-TT-FALLBACK-LAST-WINS: the last channel is the latest attempt. D-TT-PAPER-INVISIBLE: a paper
  // channel never reports delivery, so a print state there stays in_progress.
  const outcome = channels.at(-1)?.outcome ?? 'unknown';
  return { documentId: raw.documentId, outcome, channels };
}

/**
 * The newest document of a resent invoice, which comes back as a new document (D-TT-RESEND-NEW-DOCUMENT).
 * Picks the greatest `lastChange` when every document has a readable one (later wins ties), else the last document.
 */
export function latestDocument(documents: readonly TrackedDocumentRaw[]): TrackedDocumentRaw | undefined {
  const times = documents.map((d) => (typeof d.lastChange === 'string' ? Date.parse(d.lastChange) : NaN));
  if (times.some(Number.isNaN)) return documents[documents.length - 1];
  let best = -1;
  times.forEach((t, i) => {
    if (best < 0 || t >= times[best]!) best = i;
  });
  return documents[best];
}
