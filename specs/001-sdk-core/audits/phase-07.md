# Phase 07 audit — ATTENTION (86)

Scope: T081..T089 (US5 Channel Lookup). Commits: test 782f3b6, ruling ecd776e, test 2c827f0
(dispute follow-up), impl bcfa426. Base a5c2769. Ids: Story 5 #1–#8, FR-017..FR-020, FR-031, SC-002
(D-LOOKUP-ID-FORMAT); drift D-LOOKUP-PENDING-404, -EXTENDED-PENDING-400, -ID-FORMAT, -MATCHED-ONLY,
-NOT-CONFIGURED, -EXTENDED-PROD-ONLY; phase-06 carry-overs D-RULES-EXPECTED-PATTERN, D-RULES-KEY-CASING.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | Story 5 #4, #8, FR-018 in test/unit/lookup-checks.test.ts; #1–#3, #5, #7, FR-017, FR-020, FR-028 in test/integration/lookup.test.ts; #1, #2, #6, FR-019 in test/unit/lookup-map.test.ts; #5, FR-017 wait in test/unit/wait.test.ts; FR-031, FR-018/019 types in test/types/lookup.test-d.ts; SC-002 coverage of D-LOOKUP-ID-FORMAT in test/unit/omni-checks.test.ts via COVERED_ELSEWHERE. Every new test title carries an id. Drift ids cited in src (api.ts, checks.ts, lookup-map.ts, rules.ts:83, local-check.ts:21). D-LOOKUP-EXTENDED-PROD-ONLY is `tests: none`, `check: none` (accepted: environment fact). |
| 2 | TDD evidence | PASS | 782f3b6 < 2c827f0 < bcfa426. Red at 2c827f0 (temp worktree, removed): 104/104 lookup unit+integration tests fail (`mapLookup is not a function`, `lookup.start` undefined, ...) and omni-checks SC-002 fails on `[ 'D-LOOKUP-ID-FORMAT' ]` uncovered/not automatic; test:types 9 errors (unused `@ts-expect-error` on missing types). No new test passed vacuously at red. |
| 3 | Role separation | PASS | 782f3b6, 2c827f0: test/** + tasks.md only. bcfa426: src/**, docs/drift.md, etc/*.api.md, tasks.md; no test/**. `node scripts/check-commit-roles.ts --range a5c2769..HEAD` exit 0. 2c827f0 matches the ruling below (map, tests-line check, title scan, reverse check, arrayContaining extended); the :237 title was not renamed (cosmetic). |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test 948/948 (three runs, no flakes), test:types 55/55, test:property 3/3, build, api:check, pack:check, type-coverage (99.59 %; 100 % entry points), safety (52 commits, no leaks), test:consumers (esm+cjs), commit-roles. Mutation (lookup-map, lookup/checks, lookup/api, wait): all files 85.53 % (break 80 met); lookup-map 87.30, checks 95.87, api 72.62, wait 77.78. Matches implementer's report. |
| 5 | Constitution I–VII + Security | PASS | No new dep (package.json unchanged). No logging in src/lookup, src/helpers/{wait,lookup-map}.ts. Synthetic data only (`19000…` numbers, `ref-N`, example.com); the not-configured sentence in tests is a short observed API string already public in the Apache-2.0 sibling's test mappings. FR-020: candidates go in bodies only; read URLs take only a UUID-checked id (checks.ts:42); events carry operation/method/status/duration/retried, no path or fields; error message is fixed per kind; vendor body non-enumerable per contracts/errors.md:22; start `bad_request.fields` cut to `channels`/`candidates`/`subCustomers` (api.ts:47-53); planted-value test (lookup.test.ts:205) green. Fallback hook (request.ts:139) runs after the 401 replay and before error mapping: no new retry path, send untouched; pending event = status 404/400 with no `errorKind` (not an error, so not in the errors counter: consistent with public-api.md:137). Abort: every op passes `opts` to the transport; waitForLookup forwards `signal` to each read and rejects `cancelled`. Ports credited in headers (lookup-map.ts:3, same author, same Apache-2.0 licence, sibling has no NOTICE). subCustomers runtime check absent: data-model gives no constraint and FR-018 does not list it; fine. |
| 6 | Test quality | FAIL (minor) | Behaviour-level, fake timers in wait.test.ts, no flakes. Gaps shown by surviving mutants: FR-020 field trimming untested (api.ts:51 `fields: []` and api.ts:26 `new Set([])` survive; the leak test passes on an empty list); pending edges untested (api.ts:37 non-JSON 404 still `route_not_found` per D-LOOKUP-PENDING-404; api.ts:41 non-400 "invalid lookup" stays an error; api.ts:44 anchors: 400 "invalid lookup id" must not be pending); checks.ts:19 no unknown-channel case; checks.ts:13 no 1-char candidate/referenceId pass; checks.ts:30-31 recipient value `null`/string and explicit `undefined` keys untested; wait.ts:33-34 invalid `attempts`/`intervalMs` untested, cancelled `operation` not asserted; lookup-map.ts:20,27 punctuation-only candidate, :23 whitespace-only error, :42 duplicate referenceId first-wins untested; pending event shape (status, no errorKind) not asserted. Equivalent: lookup-map.ts:11 upper/lower case, api.ts:69/79 `method: ''` (undici defaults GET), checks.ts:42 `typeof` (UUID.test coerces). |
| 7 | Lazy code | PASS | Flat modules (api 82, checks 43, wait 41, lookup-map 48 lines); reuses UUID (omni/checks.ts:6), `rec`/`isList`, `checkPositive`. One generic transport hook instead of per-op status handling. Minor: api.ts:29 `json` re-implements part of request.ts:59 `parseBody` (needs "is JSON" signal; acceptable). pending400 also accepts a JSON-string body and a trailing period: lenient, untested (see 6). |

Spec gaps the test-writer filled (judged): ExtendedLookupResult shape (results + missing + failedChannels) taken from the sibling, consistent with Story 5 #6 and contracts/public-api.md:82, but data-model.md defines only LookupChannelResult; failed channel reported once = Story 5 #6 (ok); "configuration is missing" substring = D-LOOKUP-NOT-CONFIGURED (ok, documented); 400 body formats text + JSON message (ok, D-LOOKUP-EXTENDED-PENDING-400); unknown candidate key rejected = FR-018 "known recipient keys only" (ok); start answer without correlationId → schema = FR-028 (ok).

Carry-overs from phase-06 re-audit: closed by docs/drift.md D-RULES-EXPECTED-PATTERN and D-RULES-KEY-CASING, cited at rules.ts:83 and local-check.ts:21.

findings:
- src/lookup/api.ts:47-53: medium. The FR-020 field trimming is a security path with no positive test; `fields: []` survives. fix: integration test: start/startExtended 400 problem+json with errors `{ "$.candidates[0]": [..], "channels": [..], "<echoed value>": [..] }` → `fields` equals `['candidates', 'channels']` (order as returned) and the echoed key is absent. owner: test-writer.
- src/lookup/api.ts:37-44: low. Pending parsing edges unpinned. fix: tests: plain read 404 text/plain → `route_not_found`; extended read 400 "invalid lookup id" → error, not pending; extended read 500 with body "invalid lookup" → error. owner: test-writer.
- src/helpers/wait.ts:33-34, :7: low. fix: tests: `attempts`/`intervalMs` of 0, -1, NaN, '1' → `config` naming the field, read never called; cancelled error has `operation: 'waitForLookup'`. owner: test-writer.
- src/lookup/checks.ts:13,19,30-31: low. fix: cases: channel 'Email' and ['Kivra','Email'] → `channels`; 1-char candidate and referenceId pass; `kivraRecipient: null` / `'x'` → `candidates`; `{ referenceId, kivraRecipient: undefined }` only → `candidates`. owner: test-writer.
- src/helpers/lookup-map.ts:20,23,42: low. fix: cases: candidate '---' never available and matched '' not counted; error '  ' means success; duplicate referenceId in answer → first entry used. owner: test-writer.
- test/integration/lookup.test.ts: low. Pending read event shape not asserted. fix: assert the pending read event has `status` 404 (plain) / 400 (extended) and no `errorKind`. owner: test-writer.
- src/helpers/wait.ts:10-21: low. An abort between a read resolving and `sleep` registering its listener is not seen until the interval ends (bounded delay of `intervalMs`, then `cancelled`). fix: in `sleep`, reject at once when `signal?.aborted`; test with an abort fired inside the read before it resolves. owner: test-writer (test first), then implementer.
- src/schemas/lookup.ts:7: info. `LookupStarted.correlationId` is "UUID, any case" in data-model but the start answer accepts any string; a non-UUID id surfaces later as `request_invalid` on read. fix: optional: `z.string().regex(UUID)` → `schema` on start. owner: test-writer (test first), then implementer.
- specs/001-sdk-core/data-model.md:157: low (docs). ExtendedLookupResult is used in contracts and code but not defined in data-model. fix: add `ExtendedLookupResult = { results: { referenceId; available; notAvailable; missing? }[]; failedChannels: { channel; reason }[] }`. owner: orchestrator (spec).

deductions: -5 FR-020 trimming untested (security path, surviving mutant); -4 pending parse edges and drift-stated route_not_found untested; -2 wait abort race; -2 data-model lacks ExtendedLookupResult; -1 survivors judged equivalent by reading only.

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
