# Phase 09 audit — ATTENTION (85)

Scope: T102, T103 (US7 cancel any call). Commits: test a2ede98 (67 cancel tests + phase-08
carry-overs), d8c1aa4 (tasks.md only; T103 closed as no-op). Base b0d70e7. Ids: Story 7 #1–#3,
FR-026, SC-005, FR-009 (send outcome).

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | Every test title in cancel.test.ts carries Story 7 #1/#2/#3, FR-026, FR-009 or SC-005. All 21 async operations in contracts/public-api.md covered (scopes, omni.apiInfo, 2×6 document ops, lookup ×4, tracking ×2, helpers.waitForLookup). `setCredentials` is sync and `close` takes no options: not cancellable by contract, correctly absent. Carry-over rows (tracking-checks.test.ts:113, :130) cite FR-021. |
| 2 | TDD evidence | PASS | No red possible: cancellation shipped in phases 02–08 and no impl commit exists. Substitute evidence, temp worktree at d8c1aa4 (removed): 8 abort mutations, all killed. cancel.test.ts kills M1 drop `signal: opts.signal` (request.ts:128, 21 rows time out), M2 token waiter ignores signal (token.ts:102), M3 drop pre-abort reject (token.ts:100), M6 drop cancelled mapping (agent.ts:73), M7 drop `ev.sent = true` (request.ts:117), M8 `waiter = timeout` (request.ts:108). M4 sleep ignores abort and M5 drop pre-check (wait.ts:20, :36) survive cancel.test.ts but are killed by test/unit/wait.test.ts. Green-on-first-run accepted. |
| 3 | Role separation | PASS | a2ede98: test/** + tasks.md. d8c1aa4: tasks.md. No src/** in range. `node scripts/check-commit-roles.ts --range b0d70e7..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test 1241/1241 (two runs, no flakes), test:types 61/61, test:property 3/3, build, api:check, pack:check, type-coverage 99.58 % / 100 % (122/122), safety (71 commits, no leaks), test:consumers (esm+cjs), docs:check (stub), commit-roles. Mutation: N/A, no src changed. |
| 5 | Constitution I–VII + Security | PASS | Synthetic data only (randomUUID, `cons-` prefixes, placeholder PDF). No dep change. No logging. Send never retried (REPLAYABLE unchanged). Every op abortable (proved by M1). Security "cancellation never leaves a create request in an unknown state without saying so" holds: finding 1 over-reports `unknown`, it never hides it. |
| 6 | Test quality | FAIL (minor) | Behaviour-level: real stalled mTLS server, socket close checked, shared token gate. Real timers justified (real sockets); 100 ms bound measured from `abort()` only, after `arrived`. Gaps: (a) pre-aborted send rows use only a cold client; with a cached token the SDK reports `outcome: 'unknown'` with 0 API requests (audit probe), contract says `not_sent` (contracts/errors.md:52, ADR 0009). (b) pre-aborted rows check `apiRequests()` only: M8 starts a token fetch on a pre-aborted non-send call and those rows stay green. (c) non-send `cancelled` errors not asserted to lack `outcome` (errors.md:19: send only). |
| 7 | Lazy code | PASS | One flat table drives all four blocks; no new helpers beyond `stall`/`closedWithin`. No src change. |

findings:
- src/transport/request.ts:117: medium. With a cached token, a send whose signal is already aborted (or aborts while the cached token resolves) sets `ev.sent = true`; undici then rejects without sending, and the error says `cancelled`, `outcome: 'unknown'` (probe: 0 API requests). The contract says `not_sent`. fix: `if (opts.signal?.aborted) throw new StralforsError('cancelled', { operation });` directly before `ev.sent = true`. owner: implementer, after the test below is red.
- test/integration/cancel.test.ts:147: medium. The FR-009 pre-aborted send rows cover only a cold client. fix: add a row that primes the token (e.g. `apiInfo()` once), then sends with an aborted signal; expect `cancelled`, `outcome: 'not_sent'` and no new API request. owner: test-writer.
- test/integration/cancel.test.ts:130: low. Pre-aborted rows don't check token requests, so M8 (request.ts:108 `waiter = timeout`) survives. fix: also `expect(server.tokenRequests()).toHaveLength(0)`. Today's code already sends no token request (probe), so this is a regression pin. owner: test-writer.
- test/integration/cancel.test.ts:107: low. Non-send `cancelled` errors are not checked for a missing `outcome`. The contract settles this (errors.md:19, send only), so it is no spec gap. fix: `expect(err.outcome).toBeUndefined()` for rows without `send`. owner: test-writer.

Judged items:
- Green on first run: acceptable. Abort handling was built test-first in phases 02–08. The mutation
  kill table under item 2 shows this phase's tests fail when cancellation breaks.
- Pre-aborted token fetch: a pre-aborted call should start no token fetch. Current code meets this
  (token.ts:100 rejects before `load()`). Only the test pin is missing (finding 3).
- `outcome` on non-send cancelled errors: specified as absent (errors.md:19). Add the test pin, no
  spec change.
- SC-005 in CI: two local runs green. The bound covers abort to settle only (server start and
  handshake excluded), and a cancelled call never waits for I/O. Risk under CI load is low. If it
  flakes, keep the bound and run this file without file parallelism. Never add retries.

deductions: -5 no red run (mutation kills used instead) · -5 send outcome defect found by audit probe, not by the phase's tests · -5 SC-005 real-timer bound not yet observed on CI runners.
