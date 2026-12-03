# Phase 11 audit

## Rulings

### R1 (T132): existing "known status name kept as received" rows — AGREE (change rows)

Evidence: spec.md FR-022 and Story 6 #7 keep a raw status only when it is an exact known status name
or a single word of letters (1–64). src/helpers/tracking-map.ts:48 `safeStatus` tests
`EXACT.has(norm(status))`, `norm` strips all whitespace and lower-cases (:38), so padded and spaced
variants pass. That is wider than the spec and leaks free text shaped like a known name.

Ruling:
- "exact" means character-exact against `TRACKING_STATUSES` (src/constants.ts:80). No trimming, no
  case folding, no whitespace collapsing.
- A case variant of one word (`delivered`, `VERIFIEDDELIVERED`) still passes, but through the
  single-word rule, not as a known name.
- test/unit/tracking-map.test.ts:77: the test writer moves `'Verified Delivered'`, `' Rejected\t'` and
  `'Production file created'` out of the "kept as received" `it.each` into a case that expects
  `status: 'other'`. That case still asserts `outcome` is not `'unknown'`: classification stays
  case- and whitespace-insensitive (D-TT-STATUS-VOCABULARIES), so the assertion is kept, not weakened.
  `'Delivered'`, `'delivered'` and `'VERIFIEDDELIVERED'` stay as they are.
- Implementer note: every `TRACKING_STATUSES` entry is one word of letters, so after the fix the
  exact-name check adds nothing beyond `/^[A-Za-z]{1,64}$/`. Drop it, or keep it with a comment saying
  it guards a future multi-word name. Do not keep the `norm` form in `safeStatus`.
owner: test-writer (rows), implementer (src).

### R2 (T125): kind for unlisted 4xx — AGREE `bad_request`

Evidence: FR-025 sets `retryable` to true only for `timeout`, `rate_limited` and `upstream` (5xx, 408,
resets). src/errors/map.ts `default:` sends every other status to `upstream` (retryable), so a 405 or
422 tells `send` callers to resend, which contradicts FR-025. Other kinds checked:
- `too_large`: rejected. It is raised for response size (src/transport/agent.ts:66, template "The
  response exceeded the size limit."), so a 413 request-size refusal would get a false message.
- `validation_failed`: rejected. Its details are composite-fault `violations`, and those bodies are
  not present here.
- `request_invalid`: rejected. It is the local check, raised before any request.
- A new kind: not needed (YAGNI). It would be a minor release with no consumer asking for it.
`bad_request` is the non-retryable kind for "the server refused the request as sent", and its
template ("The request could not be read by the API.") fits.

Conditions:
- The implementer routes 4xx other than 400/401/403/404/408/409/429 to `bad_request` with `fields`
  always present (from problem-details `errors` when the body has them, else `[]`), the same shape as
  for 400. `errors` stays non-enumerable. 408 stays `upstream`, 5xx and other non-4xx stay `upstream`.
- contracts/errors.md: in the `bad_request` row, "Raised when" becomes "400 problem-details (binding
  errors); any other 4xx not listed here (e.g. 405, 413, 415, 422)". The `upstream` row becomes "5xx,
  408, other non-4xx statuses; reset after a successful response". The Send outcome row "server
  answered 4xx (400, 401, 403, 404, 409)" becomes "server answered any 4xx" with
  `outcome: not_sent`. This matches src/transport/request.ts:171, which already sets `not_sent` for
  every 4xx.
owner: implementer (src + contract).

## Verdict

# Phase 11 audit — NO-GO (85)

Scope: T122–T136 plus d5de356, c807ebe (constants). Range `origin/main..e276514` (21 commits; c807ebe
is inside the range, so the gate run at e276514 covers it).

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS (T122–T136) / FAIL (constants) | T123 test/types/helpers.test-d.ts names all 8 functions, 11 `@ts-expect-error`; T124 test/types/schemas.test-d.ts; T125 test/unit/errors.map.test.ts (405/413/415/422 sweep, fields [], 418); T132 test/unit/tracking-map.test.ts; T136 tracking-map.test.ts:182-230 + test/types/tracking.test-d.ts (FR-043, Story 6 #8, D-TT-RESEND-NEW-DOCUMENT). T129: D-OMNI-CHANNELS-SCOPE, D-RULES-EXPECTED-PATTERN, D-RULES-KEY-CASING, D-RULES-PARTY-SEGMENT, D-RULES-FREE-TEXT in test titles; D-OMNI-ENGINE-EXCEPTION at src/errors/map.ts:16. `INVOICE_TYPE_CODE_INFO`, `PAYMENT_MEANS_CODE_INFO`, `InvoiceTypeCode`, `PaymentMeansCode`: no test and no spec id (grep test/ = 0 hits). |
| 2 | TDD evidence | PASS (T122–T136) / FAIL (constants) | Red runs re-run in a temporary worktree: 25f797d -> 24 failed (schemas.test-d 5, errors.map 7, tracking-map 12), all on asserted behaviour (kind/retryable, `other`, missing `shape`). 488a9d3 -> 9 failed in tracking-map, `latestDocument is not a function` (new export; accepted as red for a new function) + type test. Order: 35e16ee/25f797d < e651aed, 5b0a8b0, ffa5501; 488a9d3 < a5f616e. Suite was red from 5b0a8b0 to 57bfee5: ffa5501 -> 1 failed, `FR-024: status 418 -> upstream`, fixed only by 488a9d3. d5de356 and c807ebe are `feat` with no preceding test commit (Constitution V). |
| 3 | Role separation | PASS | `node scripts/check-commit-roles.ts --range origin/main..HEAD` rc=0. test commits 35e16ee, 25f797d, 488a9d3, f0197e1 touch only test/**; fix/feat commits e651aed, 5b0a8b0, ffa5501, a5f616e, d5de356, c807ebe touch no test/**; refactor e276514 src only. T136 agent separation is evidenced only by commit content and differing co-author trailers (Sonnet on 488a9d3 and a5f616e), not by session records. |
| 4 | Gates | PASS | Own runs at e276514: vitest 1419 pass/2 skipped twice (no flake), lint, typecheck, test:types 84, test:property, api:check, pack:check, type-coverage, docs:check, safety (all rc=0), `TS_VERSION=6 npm run test:consumers` esm+cjs "type-check ok with TypeScript 6.0.3" (no skipLibCheck). Orchestrator log at same sha: test 1335/2, build, contract-drift 81/81 baseline, mutation 94.35 (break 80): map.ts 95.00, tracking-map 100, lookup/api 90.48, tracking/api 100, attachments 100, request 94.55 (log inspected, not re-run). |
| 5 | Constitution I–VII + Security | FAIL | VI: only changeset is .changeset/describe-code-lists.md (constants). No entry for user-visible T125 (405/413/415/418/422 change from retryable `upstream` to non-retryable `bad_request`: default-behaviour change, minor + breaking note in 0.x), T132 (status values now `other`), T124 (history now shape-checked, can raise `schema`), T136 (new `latestDocument` export, new typed fields). V: constants shipped without a test. I/Security: UNCL1001/UNCL4461 texts are public UN/CEFACT code-list text, no vendor or identity content; safety (gitleaks + denylist) clean. II: no package.json change, no new dependency. III: no logging added. VII: D-TT-RESEND-NEW-DOCUMENT in docs/drift.md, cited in src/types/tracking.ts and src/helpers/tracking-map.ts. Send not retried, abort tests unchanged. Amendments: constitution 1.5.1 (seeded generators, T130), plan.md Enforcement (T133), ADR 0024:27 one-time 0.1.0 exception (T135). |
| 6 | Test quality | PASS with findings | latestDocument tests check behaviour (identity of returned document, ties, missing/null/unparseable, fraction digits, resend outcome); no timers involved; two identical runs. Gaps: no runtime test of the nested history shape check or of the new tracking schema fields. |
| 7 | Lazy code | PASS | latestDocument is one map + one loop; `badRequest` helper reused by 400 and default branch; R1 exact-name check dropped as ruled. No speculative config. |

Per task:

| Task | Status | Evidence |
|---|---|---|
| T122 | PASS | 4c09809 .github/workflows/release.yml: lint, typecheck, test, test:types, test:property, build, api:check, pack:check, type-coverage, docs:check, safety (gitleaks, fetch-depth 0), test:consumers TS 6, mutation, all before publish. |
| T123 | PASS | 35e16ee test/types/helpers.test-d.ts; test:types 84 pass. |
| T124 | PASS | e651aed removes all `as unknown as` / `as z.ZodType` casts in src/schemas (grep 0); schemas.test-d.ts red 5 -> green; history channels, deliveryDocuments, statusHistory checked (src/schemas/tracking.ts:33). |
| T125 | PASS | src/errors/map.ts:96; contracts/errors.md rows per R2; 418 row at test/unit/errors.map.test.ts:97 `[418, 'bad_request', false]` matches R2 (unlisted 4xx). |
| T126 | PASS | da759dc stryker.config.json mutate adds 4 files; scores above. |
| T127 | PASS | 3f3d57d regex `^(feat|fix|test)(\([^)]*\))?!?:`; range check rc=0. |
| T128 | PASS | release.yml publish step `--tag next` when version contains `-`. |
| T129 | PASS | see row 1. |
| T130 | PASS | b25be8a constitution 1.5.1, plan.md Technical Context/Testing; cbe04c5 ADR 0021:18. |
| T131 | PASS | 945d0c7 drops `--skipLibCheck`; own consumer run type-check ok. |
| T132 | PASS | ffa5501 src/helpers/tracking-map.ts:49 single-word rule only; R1 rows in 25f797d. |
| T133 | PASS | plan.md "Enforcement" paragraph; ADR 0023. |
| T134 | PASS | contracts/errors.md `token_format` "reserved: not raised by this version". |
| T135 | PASS | docs/adr/0024-release-changesets-trusted-publishing.md:27. |
| T136 | PASS (code, tests) | 488a9d3 -> a5f616e -> f0197e1 (test-only lint hoist) -> e276514 (src refactor, tests green, tracking-map mutation 100). Changeset missing (row 5). |

findings:
- .changeset/: high missing Changesets entry for T124, T125, T132, T136 (Constitution VI). fix: add one `minor` changeset naming `latestDocument` and the typed tracking fields, the history shape check, the status `other` rule, and marking as breaking that unlisted 4xx (405, 413, 415, 418, 422) now raise non-retryable `bad_request` instead of retryable `upstream`. owner: implementer.
- src/constants.ts:63, src/constants.ts:88: high `INVOICE_TYPE_CODE_INFO` / `PAYMENT_MEANS_CODE_INFO` shipped in feat commits d5de356, c807ebe with no test (Constitution V; exhaustiveness is only enforced by the `Record<InvoiceTypeCode, …>` annotation). fix: unit test that the keys equal `INVOICE_TYPE_CODES` / `PAYMENT_MEANS_CODES` and every name and description is a non-empty string, plus type tests for `InvoiceTypeCode` / `PaymentMeansCode`; the user records the test-after order as an accepted exception (spec id under FR-037 or a new FR). owner: test-writer (tests), user (exception).
- .changeset/describe-code-lists.md:2: low new exports released as `patch`. fix: `minor` (a minor entry from the first finding raises the bump anyway). owner: implementer.
- test/unit/errors.map.test.ts:97: medium existing 418 row contradicted R2 and was left out of 25f797d, so 5b0a8b0..57bfee5 (9 commits) had a failing test (`status 418 -> upstream`); the implementer committed red instead of reporting. Final row is correct. fix: none for the code; test writer sweeps existing assertions a ruling touches in the same test commit, implementer stops on any red test outside the phase's new ones. owner: test-writer, implementer.
- src/schemas/tracking.ts:33: low nested history shape check (T124) has type tests only; test/integration/tracking.test.ts:147 covers only a non-object body. fix: integration test that `channels: 'x'` or `deliveryDocuments: [1]` raises `schema` with the path. owner: test-writer.
- src/schemas/tracking.ts:11, src/schemas/tracking.ts:18: low new `pages`, `fileId`, `documentKeyId`, `deliveryTime`, `lastChange` schema fields are not exercised at runtime; a non-number `fileId` from the API now raises `schema` for `tracking.search`. fix: integration test with these fields present (synthetic) and one with a wrong type; confirm the number type against the drift record. owner: test-writer.
- 488a9d3, a5f616e: low commit messages carry no red/green run summary (plan per-phase sequence steps 1-2). fix: summarise in the PR description. owner: test-writer, implementer.
- docs/diagrams/phase-workflow.html: low Archify view not regenerated; still shows the old commit check (feat only, phase scope). fix: regenerate from docs/diagrams/phase-workflow.md. owner: adr-writer.

deductions: -5 mutation not re-run by the auditor (orchestrator log at the same sha e276514 inspected); -5 T136 agent separation evidenced only by commit content and trailers; -5 judgement that T124/T132 behaviour changes need a changeset and T125 counts as breaking under Constitution VI.

Path to GO: add the changeset (finding 1) and the constants tests with the user's recorded exception (finding 2); the low findings can follow as ATTENTION items.

## Re-audit (after 631fe4f, c868aed)

# Phase 11 re-audit — ATTENTION (90)

Scope: `301ba03..c868aed`. 631fe4f touches only test/** (3 files); c868aed touches only .changeset/** (2 files).

User exception (recorded): the user accepted the test-after order of `INVOICE_TYPE_CODE_INFO` /
`PAYMENT_MEANS_CODE_INFO` (feat commits d5de356, c807ebe, tests added later in 631fe4f) as a one-time
exception to Constitution V. It sets no precedent. The user chose "Minor, marked breaking" for the bump.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | test/unit/constants-info.test.ts and test/types/constants-info.test-d.ts cite FR-037; test/integration/tracking.test.ts new cases cite FR-031 (history shape) and FR-043 (new fields). |
| 2 | TDD evidence | PASS (with user exception) | T122–T136 as before. Constants: test-after, accepted by the user as a one-time exception (above). 631fe4f is a test commit after the code, so it was green when written (no red run possible). |
| 3 | Role separation | PASS | `git diff --name-only` 631fe4f: test/** only; c868aed: .changeset/** only. |
| 4 | Gates | PASS | Own runs at c868aed: `npm test` 1347 passed / 2 skipped (33 files), run twice, same result; `npm run test:types` 85 passed (11 files); typecheck rc=0; lint rc=0; safety rc=0 (gitleaks: no leaks found). No src/** change since e276514, so earlier mutation, build and consumer runs still hold. |
| 5 | Constitution I–VII + Security | PASS | VI: .changeset/phase-11-convergence.md `minor`, opens with **Breaking:** for unlisted 4xx -> non-retryable `bad_request`; .changeset/describe-code-lists.md now `minor`. Wording checked against the code: src/errors/map.ts:93-96 (4xx except 408 -> `badRequest`, fields from `errors` or []; 408/5xx/other -> `upstream`); src/helpers/tracking-map.ts:64 `latestDocument`; src/helpers/tracking-map.ts:50 single-word rule -> `other`; src/schemas/tracking.ts:11-20 (new fields), :33-40 (history shape check); contracts/errors.md:43 `token_format` reserved. Test data synthetic (randomUUID, `INV-…`, `2030-…`). No dependency, logging or src change. |
| 6 | Test quality | PASS with findings | constants-info: key set equals the code lists, names and descriptions non-empty; type test pins keys to the unions. tracking: nested `statusHistory` not an array -> `schema`, well-formed history passes, the 5 new fields pass through and each wrong type -> `schema`. Error tests assert `kind` and `operation` only, not the issue path (residual, below). |
| 7 | Lazy code | PASS | No code change. One `withFields` helper used by 6 cases. |

Finding status:
1. .changeset missing (high): RESOLVED in c868aed (phase-11-convergence.md, minor, breaking note; wording matches the code).
2. constants untested (high): RESOLVED in 631fe4f (unit + type tests); test-after order closed by the user's one-time exception.
3. describe-code-lists patch (low): RESOLVED in c868aed (`minor`).
4. 418 row left red over 5b0a8b0..57bfee5 (medium, process): OPEN, ATTENTION. No code fix; process rule stands. owner: test-writer, implementer.
5. nested history shape untested at runtime (low): RESOLVED in 631fe4f (test/integration/tracking.test.ts, `statusHistory: 'not-an-array'` -> `schema`). Residual: the test does not assert the issue path. owner: test-writer.
6. new tracking fields not exercised (low): RESOLVED in 631fe4f (pass-through and 5 wrong-type cases). Residual: `fileId` / `documentKeyId` typed `number` (src/types/tracking.ts:49,51) with no drift record backing the type; a string from the API now raises `schema`. owner: implementer (confirm with a drift id or relax to `number | string`).
7. 488a9d3, a5f616e no red/green summary (low): OPEN, ATTENTION. fix: summarise in the PR description. owner: test-writer, implementer.
8. docs/diagrams/phase-workflow.html stale (low): OPEN, ATTENTION. fix: regenerate from docs/diagrams/phase-workflow.md. owner: adr-writer.

findings:
- test/unit/errors.map.test.ts:97: medium (process, finding 4) red suite committed across 9 commits. fix: test writer sweeps assertions a ruling touches; implementer stops on any unrelated red. owner: test-writer, implementer.
- 488a9d3, a5f616e: low no red/green run summary (finding 7). fix: PR description. owner: test-writer, implementer.
- docs/diagrams/phase-workflow.html: low stale Archify view (finding 8). fix: regenerate. owner: adr-writer.
- src/types/tracking.ts:49: low `fileId`/`documentKeyId` number type not backed by a drift id (finding 6 residual). fix: cite or record the observed type in docs/drift.md, or widen. owner: implementer.
- test/integration/tracking.test.ts:165: low schema error test checks kind only, not the path (finding 5 residual). fix: assert the issue path names `statusHistory`. owner: test-writer.

deductions: -5 mutation, build and consumer gates not re-run (no src change since e276514, earlier runs carried over); -5 open process findings 4 and 7 and the unconfirmed number type for `fileId`/`documentKeyId`.
