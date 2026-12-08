---
description: "Task list for nightly run reporting"
---

# Tasks: Nightly Run Reporting

**Input**: Design documents from `specs/004-nightly-reporting/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: Included. Constitution V: the test-writer commits failing tests (touching `test/**` only), then the implementer makes them pass (never touching `test/**`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 at-a-glance outcome, US2 survivors, US3 issue on failure, US4 quiet logs

---

## Phase 1: Setup

- [X] T001 (test-writer) Create synthetic fixture `test/fixtures/mutation-report.json` in the Stryker JSON shape from [data-model.md](data-model.md) (`MutationReport`, `Mutant`): 3 files, every `Mutant.status` value, one file with more than 10 non-killed mutants, one fully killed. Synthetic names only (constitution I).

## Phase 2: Foundational

- [X] T002 (implementer) Add the `json` reporter and `clearTextReporter: { reportTests: false, reportMutants: false, logTests: false, allowColor: false }` to `stryker.config.json` (survivors live in the summary and HTML report, not the log); leave `thresholds` untouched (constitution V; research R2, R5).

**Checkpoint**: `npx stryker run --mutate src/errors/map.ts` writes `reports/mutation/mutation.json`.

---

## Phase 3: User Story 1 - Outcome at a glance (P1) MVP

**Goal**: verdict, score vs threshold and per-file table.
**Independent Test**: unit test renders the fixture and asserts header, counts and table order.

- [X] T003 [US1] (test-writer) Write failing `test/unit/mutation-summary.test.ts` for `render()` in [contracts/mutation-summary-cli.md](contracts/mutation-summary-cli.md): `PASS`/`FAIL` against `breakAt`; score per [data-model.md](data-model.md) `FileScore.score` and total (Killed+Timeout count as killed; CompileError, RuntimeError, Ignored excluded); file table sorted by score ascending. Also test `renderFile(path)` for a missing file and an unparseable file: both yield the "no report produced" text. Commit red.
- [X] T004 [US1] (implementer) Create `scripts/mutation-summary.ts`: pure exported `render(report, { breakAt, top })`, `renderFile(path, opts)` with the fallback, plus CLI (`--report`, `--break` override, `--top`; break defaults to `thresholds.break` in `stryker.config.json`) printing Markdown to stdout, exit 0. Make T003 pass without editing tests.
- [X] T005 [US1] Add `npm run mutation:summary` to `package.json` and wire the always-run summary step in `.github/workflows/nightly.yml` (`if: always()`): write the output to `$RUNNER_TEMP/summary.md`, then append that file to `$GITHUB_STEP_SUMMARY`, per the workflow table in [contracts/mutation-summary-cli.md](contracts/mutation-summary-cli.md).

**Checkpoint**: US1 deliverable alone gives the run page a verdict and table.

---

## Phase 4: User Story 2 - See what survived (P1)

**Goal**: capped, readable survivor and uncovered lists.
**Independent Test**: fixture file with more than 10 non-killed mutants shows 10 plus "+N more".

- [X] T006 [US2] (test-writer) Extend `test/unit/mutation-summary.test.ts`: per-file `<details>` lists `line · mutator · replacement` for `Survived` and `NoCoverage` (separate heading), line ascending, capped at `top` with `+N more`, total output under 900 KiB for a 5,000-mutant generated report. Commit red.
- [X] T007 [US2] (implementer) Implement the survivor/uncovered sections in `scripts/mutation-summary.ts`, including output truncation per [data-model.md](data-model.md) "Rendered summary". Make T006 pass.
- [X] T008 [P] [US2] Add the artifact upload step (`mutation-report`, `reports/mutation/mutation.html` and `mutation.json`, `if: always()`, `retention-days: 14`) in `.github/workflows/nightly.yml`.

---

## Phase 5: User Story 3 - Told when it breaks (P2)

**Goal**: one de-duplicated issue on mutation failure.
**Independent Test**: quickstart failure path on the branch.

- [X] T009 [US3] In `.github/workflows/nightly.yml` give the `mutation` job `issues: write` and add an `if: failure()` step: find an open issue with label `nightly` via `gh issue list`; comment on it, else `gh issue create --label nightly` with `$RUNNER_TEMP/summary.md` plus the run URL as body (research R4). Leave the `contract-drift` job unchanged. Create the `nightly` label with `gh label create` if missing, idempotently.

---

## Phase 6: User Story 4 - Quiet logs (P3)

- [X] T010 [US4] Verify the log shrink: run `npm run mutation` once locally or via `workflow_dispatch` and confirm no per-test lines remain, the score table is present and the log is under 800 lines (SC-002); record line counts before (about 3,000) and after in `specs/004-nightly-reporting/audit.md`. (Config change itself is T002.)

---

## Phase 7: Polish

- [X] T011 Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run safety`, `npm run docs:check`; fix findings in the new script only.
- [X] T012 Execute [quickstart.md](quickstart.md) on GitHub: `workflow_dispatch` on the branch, confirm summary, artifact and the failure path (temporary `thresholds.break` raised, then reverted).
- [X] T013 Phase audit by the phase-auditor, then PR. No changeset needed (no `src/` or published-file change).

---

## Dependencies

- T001, T002 first. US1 (T003-T005) is the MVP. US2 builds on T004. US3 and T008 need only T005's workflow file (same file as T005/T009, so not parallel with each other except T008 vs T006/T007).
- T003 before T004; T006 before T007 (red before green, different agents).
- T012 needs T005, T008, T009.

## Parallel example

After T005: T006/T007 (script) and T008 (workflow) run together; T009 follows T008 (same file).

## Strategy

MVP = Phase 1-3 (verdict and table). Then US2, US3, US4, polish.
