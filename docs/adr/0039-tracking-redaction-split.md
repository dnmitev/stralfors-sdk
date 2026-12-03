# 0039. Tracking: raw operations return everything, the outcome helper copies an allow-list
Status: Accepted   Date: 2026-12-03

Context: Track & Trace answers can hold recipient data. Channel statuses are sometimes free text
(for example a print state followed by a name), and status comments and history messages are free
text (FR-023, Story 6 #7, constitution I and III). Callers need the full answer for support work,
but helper output often ends up in logs and user interfaces. The first port of the outcome helper
dropped the masking guard of the project it was adapted from and copied every status verbatim;
the phase-08 audit failed it (NO-GO 84) and the spec conflict between FR-022 and Story 6 #7 was
resolved in favour of masking.

Decision: `tracking.search` and `tracking.history` return the full typed vendor answer, including
recipient data and free text; their TSDoc says so. `trackedDocument` builds its result from an
allow-list: `documentId`, and per channel `channelId`, `channelName`, `status`, `outcome`. A
status is kept only when it is an exact known name (ignoring case and whitespace) or a single word
of 1 to 64 ASCII letters; anything else becomes `other`. The outcome is still classified from the
raw status. `statusComments` and history messages never appear in helper output. There is no
history helper.

Consequences: Fields the server adds later cannot leak through the helper. Free-text statuses lose
their wording in helper output; the raw answer keeps it. Known gap, accepted by the spec: a status
that is one bare word (for example a surname alone) passes the single-word rule. Lesson: a port
must keep the source's safety guards, and a guard needs a test with a planted canary.

Alternatives: Keep the raw status for every `unknown` status (old FR-022 wording): leaks free text.
Keep only exact known names: hides new vocabulary names that are safe single words. Mask the raw
operations too: callers lose data they are entitled to, and FR-023 asks for the full answer.

Links: FR-022, FR-023, Story 6 #7; drift D-TT-STATUS-VOCABULARIES; audits/phase-08.md; ADR 0036;
data-model.md (TrackedDocument); `src/helpers/tracking-map.ts`, `src/tracking/api.ts`,
`src/types/tracking.ts`; diagrams/tracking-outcome.md; commits 1429955, 5cb5514, 4259300, 802b337.
