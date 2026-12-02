# Phase 07 audit — PENDING (full audit not yet run; this file holds the dispute ruling only)

## Disputes

### D1: test/unit/omni-checks.test.ts:241 "SC-002: every `check: automatic` drift entry has a passing and a failing case in this file" vs D-LOOKUP-ID-FORMAT

Ruling: AGREE (a). Reject (b).

Reasons:
- spec.md:589 SC-002 covers every hidden validation that is channel-independent and certain. D-LOOKUP-ID-FORMAT
  (non-UUID id answers 400; checked locally as `request_invalid` naming `correlationId`) is certain and
  channel-independent, so it is in SC-002 scope. docs/drift.md legend: `automatic` = "a local check the SDK
  runs before sending"; that is what the SDK does. Relabelling it `none` would misstate the record and drop
  the entry out of the SC-002 coverage guard: (b) weakens SC-002.
- CASES runs `checkSendRequest('invoices', ...)`; a lookup read id is not an Omni send body, so the case
  cannot live in that table. The "in this file" constraint is incidental, not the intent of SC-002.

Allowed test change (test-writer only, test/** only; nothing else in the two files may change):
1. omni-checks.test.ts: add one explicit map, e.g.
   `const COVERED_ELSEWHERE: Record<string, string> = { 'D-LOOKUP-ID-FORMAT': 'test/unit/lookup-checks.test.ts' };`
2. Rename the test at :241 to "SC-002: every `check: automatic` drift entry has a passing and a failing case"
   and make it require, for each automatic id, either the current CASES condition (unchanged) or ALL of:
   - the id is a key of COVERED_ELSEWHERE;
   - the mapped file is listed on that entry's `- tests:` line in docs/drift.md;
   - the mapped file's source contains a test title holding the id and `request_invalid` (failing case)
     and a test title holding the id and `accepted` or `passes` (passing case).
3. Add: every key of CASES and COVERED_ELSEWHERE is a `check: automatic` id (no stale or mislabelled entries).
4. lookup-checks.test.ts: put `D-LOOKUP-ID-FORMAT` into the two `it.each` titles in the
   "lookup result id" block (rename only; assertions, inputs and BAD list unchanged).
5. Keep the test at :237 (arrayContaining D-OMNI-MISSING-ACTION-ID, D-OMNI-TIMESTAMP) unchanged and add
   D-LOOKUP-ID-FORMAT to it so a later relabel to `none` fails.

Not allowed: deleting or loosening the CASES pass/fail condition, a blanket "id appears anywhere in test/"
scan, or any change that lets an automatic entry pass with only a passing or only a failing case.

Order: test-writer commits the change above (red run not required: rename plus coverage guard; it must be
green against the implementer's drift.md and red if D-LOOKUP-ID-FORMAT is removed from the map). Implementer
keeps `check: automatic`.
