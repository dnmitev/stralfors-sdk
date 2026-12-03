// Channel Lookup mapping helpers (FR-019). Pure, no I/O; outputs carry booleans, channel names,
// reference ids and fixed reasons only, never vendor sentences.
// Ported from the Apache-2.0 sibling MCP server (src/stralfors/lookup.ts, extended-lookup.ts).
import type { ExtendedLookupRead, ExtendedLookupResult, LookupChannelResult, LookupFailReason, LookupRead } from '../types/lookup.js';

// D-LOOKUP-NOT-CONFIGURED: the channel-not-set-up sentence says the configuration is missing.
const NOT_CONFIGURED = /configuration is missing/i;
const failReason = (error: string): LookupFailReason => (NOT_CONFIGURED.test(error) ? 'not_configured' : 'error');

/** Spelling-insensitive key: Unicode letters and digits only (NFKC, lower case); an empty key never matches. */
const normalise = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Turns a done plain lookup into one boolean per input candidate and channel, in input order
 * (D-LOOKUP-MATCHED-ONLY). Candidates compare ignoring case, spaces and punctuation. `unrecognised`
 * counts matched entries that match no input candidate.
 */
export function mapLookup(candidates: readonly string[], read: Extract<LookupRead, { state: 'done' }>): {
  /** one entry per channel, `available` in candidate order */
  results: LookupChannelResult[];
  /** matched entries that match no input candidate */
  unrecognised: number;
} {
  const keys = candidates.map(normalise);
  const known = new Set(keys.filter((k) => k !== ''));
  let unrecognised = 0;
  const results = read.results.map(({ channel, matchedCandidates, error }): LookupChannelResult => {
    const e = (error ?? '').trim();
    if (e !== '') return { channel, failed: true, reason: failReason(e) };
    const matched = new Set(matchedCandidates.map(normalise));
    for (const m of matchedCandidates) if (!known.has(normalise(m))) unrecognised++;
    return { channel, available: keys.map((k) => k !== '' && matched.has(k)) };
  });
  return { results, unrecognised };
}

/**
 * Turns a done extended lookup into available and not-available channels per reference id. With
 * `referenceIds`: one entry per id in that order, `missing` when the server did not answer it.
 * Without: one entry per answered candidate. A channel in `channelErrors` is reported once in
 * `failedChannels` and left out of the per-candidate lists.
 */
export function mapExtendedLookup(referenceIds: readonly string[] | undefined, read: Extract<ExtendedLookupRead, { state: 'done' }>): ExtendedLookupResult {
  const failed = new Map(read.channelErrors.map((e) => [e.channel, failReason(e.error)]));
  const keep = (list: readonly string[]) => list.filter((c) => !failed.has(c));
  const byRef = new Map<string, (typeof read.candidates)[number]>();
  for (const c of read.candidates) if (!byRef.has(c.referenceId)) byRef.set(c.referenceId, c);
  const results = (referenceIds ?? [...byRef.keys()]).map((referenceId): ExtendedLookupResult['results'][number] => {
    const c = byRef.get(referenceId);
    return c ? { referenceId, available: keep(c.availableInChannels), notAvailable: keep(c.notAvailableInChannels) } : { referenceId, available: [], notAvailable: [], missing: true };
  });
  return { results, failedChannels: [...failed].map(([channel, reason]) => ({ channel, reason })) };
}
