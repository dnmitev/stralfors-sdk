# Phase 08 audit — NO-GO (84)

Scope: T092..T099 (US6 Track & Trace). Commits: test 39b1978, impl 1429955, test 533972d (input
checks and id encoding, added after impl). Base 233f195. Ids: Story 6 #1–#7, FR-021, FR-022, FR-023,
FR-031, FR-034, FR-037 (TRACKING_STATUSES); drift D-TT-NULL-DOCUMENTS, -STATUS-VOCABULARIES,
-CHANNEL-NAMES, -PAPER-INVISIBLE, -FALLBACK-LAST-WINS, -IDS-NOT-FROM-SEND.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | FAIL | #1 tracking-checks.test.ts + types; #2, #5, FR-023/034 raw in integration/tracking.test.ts; #3, #4, #6, FR-022 in tracking-map.test.ts; FR-031 tracking.test-d.ts. Every test title carries an id. Story 6 #7 ("history entry free text ... masked by the tracking outcome helper") has no owner: contracts/public-api.md:86 defines only `trackedDocument` (search documents), no history helper; T093/T094 say "history free text masked" but the tests pin `statusComments` dropping instead. D-TT-PAPER-INVISIBLE and D-TT-IDS-NOT-FROM-SEND cited in no src and no test file although their `tests:` lines name files. |
| 2 | TDD evidence | PASS | 39b1978 < 1429955. Red at 39b1978 (temp worktree, removed): 154 tracking tests fail (`channelOutcome`/`trackedDocument is not a function`, `tracking` undefined, i.e. missing surface, same standard as phase-07); test:types 4 failures (unused `@ts-expect-error`). Note: 533972d (value checks, lastDocumentId/channelId, id encoding) came after impl and was never red; those behaviours were implemented untested first. |
| 3 | Role separation | PASS | 39b1978, 533972d: test/** + tasks.md only. 1429955: src/**, docs/drift.md, etc/*.api.md, tasks.md; no test/**. `node scripts/check-commit-roles.ts --range 233f195..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test 1150/1150 (two runs, no flakes), test:types 61/61, test:property 3/3, build, api:check, pack:check, type-coverage 100 % (122/122), safety (no leaks), test:consumers, docs:check, commit-roles. Mutation: tracking-map.ts 100 (68/68), tracking/api.ts 97.10 (67/69); matches report. |
| 5 | Constitution I–VII + Security | FAIL | No new dep (package.json/lock unchanged); no logging; synthetic data only (randomUUID, CANARY strings); every op forwards `opts` (abortable); send untouched; port credited (tracking-map.ts:3, Apache-2.0 sibling, same author). FAIL: helper output copies vendor free text. tracking-map.ts:42 copies `status` raw for every channel; `trackedDocument({channels:[{status:'Printing for SYNTHETIC-NAME'}, {status:'Sent to SYNTHETIC-NAME'}]})` returns both strings verbatim (run at audit). Contradicts Story 6 #7, the purpose of FR-023, and the helper's own TSDoc (tracking-map.ts:9 "free text and recipient data are never copied"). The sibling it was ported from masks any status that is not an exact known name (`safeMessage`, "Printing for <name>" must not pass); the port dropped that guard. Root cause is a spec conflict: FR-022 "keep the raw status for `unknown`" vs #7 "text not an exact known status name is masked". |
| 6 | Test quality | FAIL (minor) | Behaviour-level, planted canaries, no timers needed, no flakes. Gaps: the two `method: ''` survivors (api.ts:42, :49) are NOT equivalent: request.ts:109 `replayable = req.method === 'GET' \|\| REPLAYABLE.has(operation)`, so `''` disables the 401 replay for tracking (contracts/public-api.md:127 "all GETs: yes") and the event reports `method: ''`; undici defaulting to GET only hides it on the wire. No 401-replay or event test for tracking. Whitespace-only key values pass `text()` (api.ts:21), untested. Prefix-family statuses with trailing free text (#7) untested. |
| 7 | Lazy code | PASS | Flat modules (api 52, map 45, schemas 26 lines). Minor: api.ts:7 imports `withQuery` from omni/documents.ts (cross-feature; move to a shared util when a third user appears). schemas/tracking.ts:26 casts `looseObject({})` to the full nested `DocumentHistory` type: documented in the comment; acceptable for a raw op. |

Judged items:
- Story 6 #7 / history helper: unowned requirement. Either add `trackedHistory(raw)` to the
  contract (sibling has `minimiseHistory`: messages kept only as exact known names) or reword #7 to
  cover only `trackedDocument` (channel status + comments). Spec decision.
- FR-022 vs #7/FR-023: real conflict, and the current code resolves it toward leaking. Proposed
  rule: keep `status` only when it is an exact known name (EXACT keys) or a single token
  `^[A-Za-z]{1,64}$` (keeps FR-022's purpose for new vocabulary names); anything else becomes a fixed
  `'other'`, with `outcome` still from `channelOutcome`.
- Allow-list drops invoiceNumber/extDocumentId/deliveryTime: matches data-model.md:173 exactly;
  correct as specified (consumer correlates by `documentId`). Info: the sibling kept them; widen
  only via a data-model change.
- channelId: `number` in schema, type and query (safe integer); consistent with data-model. A
  vendor string id would be a `schema` error; no evidence either way. Info.
- D-TT-IDS-NOT-FROM-SEND `check: none`: correct, not a dodge. The fact is an absent response field
  plus multiple matches; it is not a hidden validation (server refusing a documented request), so
  SC-002 does not apply. The exactly-one check is FR-021/Story 6 #1, not drift. Missing citation
  remains (item 1).
- `Test` → in_progress: acceptable (not final, not delivered; same as sibling; FR-037 test needs
  every TRACKING_STATUSES entry classified; mutation kills a change). Spec #3 and
  D-TT-STATUS-VOCABULARIES do not name it: docs gap.
- history id: non-empty string check + `encodeURIComponent` into one segment, tested
  (tracking-checks.test.ts "percent-encoded"); correct. Search value checks name fields only, values
  never in the error (tested). historySchema object-only: acceptable for raw (FR-034).

findings:
- src/helpers/tracking-map.ts:42: high. `status` copied verbatim; free text (e.g. "Printing for <name>") reaches helper output; TSDoc at :9 is false. fix: orchestrator resolves FR-022 vs Story 6 #7 (proposal above); test-writer adds cases `'Printing for CANARY'` → outcome in_progress, status masked, canary absent; unknown token `'SomethingNew'` kept; `'Sent to CANARY'` masked; implementer masks non-name statuses. owner: orchestrator (spec), then test-writer, then implementer.
- specs/001-sdk-core/spec.md:303-305: medium. Story 6 #7 names a history helper that no contract or task owns. fix: add `trackedHistory` to contracts/public-api.md + data-model.md and a task pair, or reword #7 to channel status/comments. owner: orchestrator (spec).
- src/tracking/api.ts:42,49: medium. `method: ''` survivors not equivalent (disables 401 replay via request.ts:109). fix: integration test: search and history answer 401 then 200 → resolves, two API requests, event `method: 'GET'`, `retried: true`. owner: test-writer.
- docs/drift.md:401,420: low. D-TT-PAPER-INVISIBLE and D-TT-IDS-NOT-FROM-SEND cited nowhere in src or tests. fix: put the ids in the titles of the print-family (tracking-map.test.ts) and Story 6 #5 (tracking.test.ts) tests; cite D-TT-PAPER-INVISIBLE at tracking-map.ts:32. owner: test-writer (titles), implementer (src comment).
- src/tracking/api.ts:21: low. Whitespace-only key values pass and are sent. fix: test `{ invoiceNumber: '  ' }` → request_invalid naming invoiceNumber; `text` uses `v.trim() !== ''`. owner: test-writer, then implementer.
- test/unit/tracking-checks.test.ts (533972d): low. Value checks and id encoding were implemented before any test; tests-after. fix: none now; the implementer stops at the tested surface next phase. owner: implementer.
- specs/001-sdk-core/spec.md:292-296, docs/drift.md D-TT-STATUS-VOCABULARIES: low (docs). `Test` status class not stated. fix: add "Test" to the in-progress list. owner: orchestrator (spec).

deductions: -8 helper copies free text, spec conflict unresolved (security path); -4 Story 6 #7 history helper unowned; -2 non-equivalent survivors claimed equivalent; -1 two drift ids uncited; -1 tests-after for input checks.

## Re-audit — GO (90)

Commits since 72d1afe: spec 5cb5514, tasks 259251d, test 4259300, impl 802b337.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | Story 6 #7 reworded to the outcome helper ("no separate history helper"), tested in tracking-map.test.ts (7 free-text → `other`, single-word kept, known names kept) and tracking.test.ts (raw search keeps free-text status). D-TT-PAPER-INVISIBLE, D-TT-IDS-NOT-FROM-SEND now in test titles and src (tracking-map.ts trackedDocument, api.ts checkQuery). |
| 2 | TDD evidence | PASS | 4259300 < 802b337. Red at 4259300 (temp worktree, removed): 10 failed / 183 passed; 7 `toStrictEqual` status mismatches (`other` expected) + 3 whitespace keys "expected a rejection": asserted behaviour, not missing surface. 401-replay tests green at red (pin existing behaviour), as stated in the commit. |
| 3 | Role separation | PASS | 5cb5514, 259251d: specs only. 4259300: test/** + tasks.md. 802b337: src/**, docs/drift.md, tasks.md; no test/**. `node scripts/check-commit-roles.ts --range 233f195..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test 1172/1172 (two runs), test:types 61/61, test:property 3/3, build, api:check, pack:check, type-coverage 100 % (122/122), safety, test:consumers, docs:check, commit-roles. Mutation: tracking-map.ts 100 (78/78), tracking/api.ts 100 (70/70); both `method: ''` mutants killed by the 401-replay test (event `method: 'GET'`, `retried: true`, two GETs). |
| 5 | Constitution I–VII + Security | PASS | dist probe (`dist/helpers.mjs`): 'Printing for SYNTHETIC-NAME' → other/in_progress; 'Sent to x@example.com', 'Delivered 2026-01-01', 'Not-Delivered', 'Åsa' → other/unknown; 'Frobnicated' kept/unknown; 'Verified Delivered' kept/delivered. Outcome still from the raw status. No new dep, no logging, synthetic data only. |
| 6 | Test quality | PASS | Masking boundaries pinned (64 vs 65 letters, digits, hyphen, email, date). Blank `lastDocumentId` and blank history id share `text()` with the tested keys (mutation 100) but have no direct whitespace case: info. |
| 7 | Lazy code | PASS | +14/-8 lines in src; one `safeStatus` line; `norm` shared with `channelOutcome`. |

Earlier findings: tracking-map.ts:42 high: closed. Story 6 #7 unowned: closed (reworded, no history helper). api.ts:42,49 survivors: closed (killed). drift ids uncited: closed. Whitespace keys: closed (trim check, values sent unchanged). 533972d tests written after the code: accepted, no action. `Test` status: closed (D-TT-STATUS-VOCABULARIES).

Spec consistency: FR-022 (unknown kept only as a single word, else `other`), Story 6 #7 (any status not a known name or single word → `other`), FR-023 (allow-list) and data-model.md:173 agree. #7 is broader than FR-022 (it also masks prefix-family and other classified statuses), and FR-022 points to #7, so they do not contradict.

findings:
- specs/001-sdk-core/spec.md (FR-022): info. The wording covers only `unknown`; #7 masks any class. fix: optional, "keep a status only when it is a known name or a single word (Story 6 #7)". owner: orchestrator (spec).
- specs/001-sdk-core/spec.md:303-307: info. Calls `statusComments` "history free text"; the history operation's `statusHistory` messages are a separate field. fix: optional wording. owner: orchestrator (spec).
- src/helpers/tracking-map.ts (safeStatus): info, accepted residual. A status that is one ASCII word (e.g. a bare surname) is kept verbatim, as the spec now allows. fix: none unless observed. owner: orchestrator.
- test/unit/tracking-checks.test.ts: info. No direct whitespace-only `lastDocumentId` / history id case. fix: add two rows. owner: test-writer.
- test/integration/tracking.test.ts:168: info. The raw free-text status test sits in describe 'tracking 401 replay'. fix: move it to 'raw operations never run the helper'. owner: test-writer.

deductions: -4 single-word rule leaves a bare-name residual (by spec); -3 FR-022/#7 wording nits; -2 blank lastDocumentId/history id not tested directly; -1 misplaced test.
