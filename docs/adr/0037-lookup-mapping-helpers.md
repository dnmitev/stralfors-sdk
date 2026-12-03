# 0037. Lookup mapping helpers give per-candidate answers and fixed reasons
Status: Accepted   Date: 2026-12-03

Context: The plain lookup lists only the candidates each channel matched, spelled as the server
normalised them (D-LOOKUP-MATCHED-ONLY). Channel errors are free text; a channel not set up for the
client says its configuration is missing (D-LOOKUP-NOT-CONFIGURED). In the extended answer a
channel error applies to the whole lookup. FR-019 asks for per-candidate results and fixed reasons,
never vendor sentences.

Decision: The raw reads return the answer as typed. Two pure helpers map it. `mapLookup` returns one
boolean per input candidate per channel, in input order. It compares Unicode letters and digits
only, ignoring case; an empty key never matches. It counts matched entries that match no input as
`unrecognised`. `mapExtendedLookup` returns available and not-available channels per reference id,
in the caller's order when ids are given, with `missing` for ids the server did not answer; the first
entry wins on a duplicate. A channel in `channelErrors` is listed once in `failedChannels` and
removed from every candidate. A failure reason is `not_configured` when the error contains
"configuration is missing" (any case), otherwise `error`; a blank error means success.

Consequences: Callers get stable booleans and reasons. The not-configured match depends on vendor
wording; a change falls back to `error`, not a crash. Normalising may join two inputs that differ
only in punctuation.

Alternatives: Return vendor sentences: leaks unstable text and may echo data. Exact string match:
misses server-normalised spellings. Report a failed channel per candidate: repeats one fact many
times.

Links: FR-019; drift D-LOOKUP-MATCHED-ONLY, D-LOOKUP-NOT-CONFIGURED; data-model.md (Channel Lookup);
contracts/public-api.md (helpers); `src/helpers/lookup-map.ts`; diagrams/lookup-lifecycle.md;
commits bcfa426, 0b4c89e.
