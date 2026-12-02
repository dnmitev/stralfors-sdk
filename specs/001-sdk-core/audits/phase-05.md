# Phase 05 audit — ATTENTION (81)

Scope: T059..T066 (US3 send). Commits: test edfd9ae, spec 1fdee49 (orchestrator: size-refusal
shape), impl 546dfc9, test 87d6375 (typecheck fix + gap cases), impl e5b49a5 (cycle guards). Base
b6cb729. Ids: Story 3 #1–#7, SC-007, FR-009, FR-015, FR-035, FR-038, FR-042; drift
D-OMNI-DUPLICATE-WINDOW, D-OMNI-PROD-TEST-FLAG-REAL, D-OMNI-SEND-NO-ID.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | FAIL (docs) | Story 3 #1–#7, SC-007, FR-009/035 in test/integration/send.test.ts titles; FR-042 send+validate x invoices+letters in test/unit/request-size.test.ts (phase-04 finding closed); FR-015/038 in test/unit/format.test.ts; FR-031 in test/types/send.test-d.ts. No test without an id. Gaps: (a) spec.md:408 FR-009 "resolve to a send receipt only on 201" contradicts documents.ts:99 + docs/drift.md D-OMNI-SEND-NO-ID "any 2xx counts as accepted"; spec is not silent, no test for 200/202/204. (b) data-model.md:38-40 + research.md:217 require `attachments` on send RequestEvents; not implemented (src/config.ts:33 RequestEvent has none), no test, no task. (c) D-OMNI-DUPLICATE-WINDOW not cited in src (409 mapping src/errors/map.ts:84). |
| 2 | TDD evidence | PASS | Order edfd9ae < 546dfc9 < 87d6375 < e5b49a5. Red at edfd9ae (temp worktree, removed): 38 failed / 4 files — `send is not a function` (14), `pdfAttachment`/`formatTimestamp is not a function` (6), `c.omni[type][op]` (3), setCredentials operation assertion, size-limit assertions; types red on missing exports. Red at 87d6375: 3 failed (send + 2x validate self-referential body: RangeError instead of `request_invalid`), green at e5b49a5. 87d6375 only adds cases / reformats; nothing weakened. |
| 3 | Role separation | PASS | edfd9ae, 87d6375: test/** (+ tasks.md ticks); 1fdee49: contracts/errors.md only; 546dfc9, e5b49a5: src/**, docs/drift.md, etc/*.api.md, tasks.md, no test/**. `node scripts/check-commit-roles.ts --range b6cb729..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test (420/420), test:types (45/45), build, api:check, pack:check, type-coverage (99.64% / 100%), safety, test:consumers, commit-roles. Mutation `--mutate attachments.ts,documents.ts,request.ts,helpers/format.ts`: all 83.48% (break 80 met); format 100, attachments 97.30, documents 87.96, request.ts 77.22. Send-outcome lines request.ts:154-161, documents.ts:91-110 (send): 0 survivors. |
| 5 | Constitution I–VII + Security | PASS | No dep change (package.json/lockfile untouched; `node:crypto` only). No console in src. Test data synthetic (randomUUID, synthetic PDF bytes). 409 conflict: ids absent from every error surface (send.test.ts:103). Exactly once: send not in REPLAYABLE (request.ts:46), POST never replayed after 401 (request.ts:104,127; test 401 -> one request); undici agent has no retry interceptor; every failure path asserts `sends()` length 1 or 0. Outcome: `ev.sent` set after the token step, before `exchange` (request.ts:112); 4xx -> not_sent, otherwise unknown after sent (request.ts:158-161); local checks/config/size/cycle -> not_sent via documents.ts:108. String `'true'` test flag refused before any request. Abortable: opts passed through; pre-abort -> not_sent, abort after body -> unknown. PROD test-flag send treated as real (drift entry, doc comment). Drift entries generic, no ids. |
| 6 | Test quality | FAIL (minor) | Behavioural (local mTLS server, public client); two green runs (420, 3.3 s). Gaps: attachments.ts:24 `ancestors.delete(v)` mutant survives — a shared (non-cyclic) object referenced twice is untested; abort or failure during the token step (after the call started, before `ev.sent`) -> not_sent untested; non-201 2xx untested; request.ts:96 cycle/BigInt `fields: []` survivors; timeout test uses a real 200 ms timer (socket-bound; accepted). request.ts 77.22% survivors otherwise in pre-phase-05 code (parseBody 49-66, 108, 117-120, 132-134, 152 NoCoverage): carry-over. |
| 7 | Lazy code | FAIL (minor) | send 20 lines, attachments 26, format 15; no new abstraction; phase-02 BigInt/cycle finding and phase-04 setCredentials/ponytail findings closed. `ponytail:` request.ts:156 (connect/TLS after `sent` -> unknown) names ceiling and upgrade path. helpers/format.ts:11-13 spells out the attachment type inline because a shared-type import makes tsup emit `dist/omni-*.d.ts`, which pack-check (scripts/pack-check.ts:8) rejects; return type deviates from contracts/public-api.md:84 (`object: EmbeddedDocumentBinaryObject`) and the workaround does not scale. |

Judged items:
- Exactly-once: holds. One request per send in every tested path; never replayed. not_sent/unknown
  boundary at `ev.sent` is conservative: any doubt reports `unknown`, which is the safe direction
  (resend with same consignment id -> accepted or `conflict`). Ponytail (connect/TLS after token ->
  `unknown`) ratified. A 201 with an oversized body -> `too_large`, `unknown`: conservative, accepted.
- Size-refusal shape (1fdee49): ratified. UTF-8 byte length of the serialised body; `fields` as
  `<filename> (<n> bytes)` largest first; names caller filenames only, no content. Defined before
  impl, test added for it in 87d6375.
- "Any 2xx accepted": NOT ratifiable as written — FR-009 says "only on 201". Behaviour is sound
  (2xx = server accepted); resolve by amending FR-009 to "2xx" (user ratification, it changes a
  MUST) plus a test, or restrict to 201 and report other 2xx as `unknown`.
- request.ts 77.22%: carry-over, not a phase-05 FAIL; phase-05 lines have no survivors except :96
  (fields) and :98 (equivalent: bodyless GET). owner: test-writer.
- RequestEvent `attachments`: unowned scope gap from data-model/R19 (T032 built RequestEvent
  without it). Needs a task now.
- Build shared chunk: owner implementer (build config: one declaration build per entry, or rename
  the chunk to .d.mts/.d.cts and allow it in pack-check). Phase 06–08 helpers that need shared
  types (rule trees, lookup inputs) will hit it; must land before phase 06 helpers.
- Cycle guard: path-tracking (`ancestors` add/delete) is correct — a shared object is walked once
  per reference, matching JSON.stringify output, so digests equal "exactly as sent"; a cycle is
  skipped and the transport refuses it as `request_invalid`, not_sent, no token request. Removing
  the send catch fallback is correct: nothing before the transport throws a non-SDK error
  (checkSendRequest uses `rec()` guards; digests never throw), and transport wraps unknowns as
  `upstream` with outcome.

findings:
- specs/001-sdk-core/spec.md:408: medium. FR-009 "receipt only on 201" vs impl/drift "any 2xx" (src/omni/documents.ts:99). fix: amend FR-009 (user ratifies) or change impl; add a 200/204 send test either way. owner: orchestrator (spec), then test-writer.
- specs/001-sdk-core/tasks.md:181-191: medium. Send RequestEvent `attachments` (data-model.md:38-40, research.md:217) has no task, test or impl. fix: add test task (send emits event with digests, other ops none) and impl task (src/config.ts RequestEvent + request.ts emit). owner: orchestrator (tasks.md), then test-writer/implementer.
- tsup.config.ts:8-10 / scripts/pack-check.ts:8: medium. Shared-type import in helpers emits `dist/omni-*.d.ts`, rejected by pack:check; forces inline types (src/helpers/format.ts:11-13), deviating from contracts/public-api.md:84. fix: per-entry declaration build or allow and rename the chunk; then type pdfAttachment as `EmbeddedDocumentBinaryObject`. owner: implementer (task before phase 06 helpers).
- test/integration/send.test.ts:266: low. Shared object referenced twice not tested (mutant attachments.ts:24 survives). fix: digest case with one embedded object referenced from two places -> two digests. owner: test-writer.
- test/integration/send.test.ts:187: low. Abort/timeout/token-endpoint failure during the token step -> not_sent untested (only pre-aborted signal). fix: slow token route + abort, and token 500 -> not_sent, zero send requests. owner: test-writer.
- test/integration/transport.test.ts: low. request.ts:96 `fields: []` and pre-phase code survivors (77.22%). fix: assert `fields` on BigInt/cycle refusal; cover parseBody and line 152. owner: test-writer (carry-over).
- src/errors/map.ts:84: low. D-OMNI-DUPLICATE-WINDOW not cited in src. fix: cite the id at the 409 mapping. owner: implementer.

deductions: -4 FR-009 201 vs 2xx conflict unresolved; -4 RequestEvent attachments unowned; -3 build chunk problem open (blocks typed helpers in 06–08, contract deviation); -2 shared-object digest untested (survivor); -2 token-step not_sent paths untested; -2 request.ts 77.22% carry-over; -1 drift id uncited; -1 real-timer timeout test.
