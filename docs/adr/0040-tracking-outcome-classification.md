# 0040. Tracking outcomes: normalised names, prefix families, last channel decides
Status: Accepted   Date: 2026-12-03

Context: Channels report statuses from several vocabularies (delivery, payment, sign order, print
production, file-level failures) in varying letter case and spacing, and names outside the
documented list appear (D-TT-STATUS-VOCABULARIES). A fallback send lists one entry per channel
tried, in order (D-TT-FALLBACK-LAST-WINS). Paper never reports delivery (D-TT-PAPER-INVISIBLE).
Tracking channel names differ from Omni channel names (D-TT-CHANNEL-NAMES). FR-022, Story 6 #3, #4, #6.

Decision: `channelOutcome` removes whitespace and lower-cases the status, then looks it up in a
table of exact names. If none matches, a prefix names a family: sign order is `delivered`;
printing, enveloping, reprints and post-processing are `in_progress`. Anything else is `unknown`;
it never throws. `Test` is `in_progress`. A document's outcome is the last channel's outcome, or
`unknown` with no channels. Print states stay `in_progress`; delivery is never inferred for paper.
Channel names pass through unchanged and are never mapped to Omni names.

Consequences: New spellings of known names classify correctly. A new vocabulary name shows as
`unknown` until the table learns it; it is not an error. A prefix family can absorb an unrelated
name that shares its prefix. Paper documents never reach `delivered`.

Alternatives: Exact match only: misses spacing and case variants. Best outcome across channels:
hides a later failure. Throw on unknown names: breaks callers on every vendor addition.

Amendment (phase 11, T132): the helper passes a raw status through only as a single word of
letters, 1 to 64 long. Anything else becomes `other`. Exact known names no longer get a wider test
that ignored whitespace and case, because that let free text shaped like a known name through.
Ruling R1 in audits/phase-11.md; commit ffa5501.

Links: FR-022, FR-037 (TRACKING_STATUSES), Story 6 #3, #4, #6; drift D-TT-STATUS-VOCABULARIES,
D-TT-FALLBACK-LAST-WINS, D-TT-PAPER-INVISIBLE, D-TT-CHANNEL-NAMES; `src/helpers/tracking-map.ts`;
diagrams/tracking-outcome.md; commits 1429955, 802b337.
