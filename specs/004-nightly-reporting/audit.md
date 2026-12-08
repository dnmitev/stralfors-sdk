# Feature 004 (nightly reporting) audit — ATTENTION (81)

Range audited: `origin/main..HEAD`; feature commits bb61b65 (spec/plan/tasks), 9ebc36e (tests T001, T003, T006),
d0e01c3 (impl T002, T004, T007), 1b351a4 (workflow T005, T008, T009), 5a01991 (quieter log, upload-artifact v7),
eedfd5d + c1a1da3 (temporary failure-path check and its revert; net diff on `stryker.config.json` empty),
ee4c79f, fd6f1a3 (task ticks). Audited 2026-12-07 on `worktree-004-nightly-reporting` @ fd6f1a3.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS (minor gaps) | Every test in test/unit/mutation-summary.test.ts cites SC-001, FR-001 or FR-003; no test without an id. FR-002, FR-004..FR-006, SC-002, SC-003 are config/workflow behaviour, verified by dispatched runs, not unit tests: 47807755645 (1b351a4, mutation success, artifact uploaded), 47817697149 and 47818802584 (eedfd5d, mutation failure) left one `nightly` issue (#17) with comments, not a second issue (SC-003). SC-002 open (T010). tasks.md cites no FR/SC ids; the size-cap test is labelled FR-001 but is a plan/data-model rule. |
| 2 | TDD evidence | PASS | 9ebc36e precedes d0e01c3. Temp worktree at 9ebc36e (removed): `vitest run test/unit/mutation-summary.test.ts` -> suite failed, `Cannot find module '../../scripts/mutation-summary.ts'` (script absent; red on import, not on assertions, same as the 002 precedent). Green at HEAD, 14 tests. |
| 3 | Role separation | PASS | `node scripts/check-commit-roles.ts --range origin/main..HEAD` exit 0. 9ebc36e touches only test/fixtures/mutation-report.json and test/unit/mutation-summary.test.ts; d0e01c3 touches package.json, scripts/mutation-summary.ts, stryker.config.json; no later commit touches test/**. |
| 4 | Gates | PASS | lint 0 (`oxlint --deny-warnings`); typecheck 0; `npm test` 1366 passed / 2 skipped, 35 files, twice; safety `ok` (gitleaks no leaks); docs:check `30 ts block(s) in 9 file(s), 0 failing`; roles 0. Mutation: script is CI tooling outside `mutate` (plan), run for information only, see item 6. |
| 5 | Constitution I-VII + Security | PASS | I: fixture synthetic (`src/alpha.ts`/`beta.ts`/`gamma.ts`, `repl-S6`-style replacements, no URLs, ids or names; grep for vendor/secret/http/long digits: 0 hits). II: no dependency change in package.json or lockfile; script uses node:fs and node:util only. V: `thresholds` unchanged on net (temporary raise in eedfd5d reverted by c1a1da3; raising is allowed); test-first and roles held. No vendor calls or secrets in the mutation job; `contract-drift` job unchanged; `issues: write` scoped to the mutation job. VI: no src/ or published-field change, no changeset needed. |
| 6 | Test quality | PASS (gaps) | Behaviour-level: asserts rendered Markdown, not internals; fixture covers every status, a >top file, a fully killed file; fallback for missing and unparseable report; 5,000-mutant size cap exercises truncation. No timers involved. No flakes over 2 runs. Auditor `stryker run --mutate scripts/mutation-summary.ts`: 58.90% (86 killed, 38 survived, 22 no coverage). Untested: `clean()` escaping and 200-char replacement cut (lines 22-26), empty report (`pct` total 0, line 20), truncation footer and `</details>` close (line 73), CLI arg/threshold handling (lines 85-94). |
| 7 | Lazy code | PASS | One 96-line script, pure `render` + `renderFile` + CLI, no abstraction; workflow adds three steps; truncation shortcut marked `ponytail:` with its ceiling (scripts/mutation-summary.ts:72). No dead code or speculative config. |

findings:
- .github/workflows/nightly.yml:49-54: minor issue/comment body can reach the 850 KiB summary cap, but GitHub rejects issue and comment bodies over 65,536 characters; worst case at top 10 (12 files x 20 lines x ~240 chars) is close to that, so a large failure could leave no issue. fix: cap the issue body (e.g. `head -c 60000` on summary.md plus a link to the run), or render the issue with a smaller `--top`. owner: implementer.
- test/unit/mutation-summary.test.ts: minor no test for Markdown escaping of `|`, backtick, `\`, `<` in replacements, the 200-char replacement cut, an empty report (`files: {}` -> 100.00%, PASS), or the truncation footer; 38 survivors in the script. fix: add fixture cases for those four. owner: test-writer.
- specs/004-nightly-reporting/tasks.md:T010: open by design; SC-002 (log under 800 lines) unverified: the only full run (47807755645) is at 1b351a4, before 5a01991 set `reportMutants: false`. fix: one full nightly on the final commit, record line counts here. owner: implementer.
- specs/004-nightly-reporting/contracts/mutation-summary-cli.md:18-21: minor workflow table drifted: run step has no `id: mutation`, summary goes to `$RUNNER_TEMP/summary.md` then the step summary, not `>> $GITHUB_STEP_SUMMARY` directly. fix: update the table to the shipped steps. owner: implementer (docs).
- specs/004-nightly-reporting/plan.md:Design 1, tasks.md:T002: minor `reportMutants: false` (5a01991) is shipped but plan and T002 list only `reportTests/logTests/allowColor`. fix: record the decision in plan Design 1 and T002. owner: implementer (docs).
- specs/004-nightly-reporting/spec.md:5: minor Status still "Draft"; tasks.md cites no FR/SC ids. fix: set delivered status; add ids to T003/T006 (FR-003, SC-001), T005 (FR-001), T008 (FR-002), T002/T010 (FR-004, SC-002), T009 (FR-005, SC-003). owner: implementer (docs).
- T011, T012, T013: open by design; T011 gates and T012 quickstart are already evidenced above and by runs 47807755645, 47817697149, 47818802584, so both can be ticked. owner: implementer.

follow-up 2026-12-08: finding 3 (SC-002) and T010 are closed, see the section at the end.

deductions: -6 test gaps on escaping/truncation/empty report (script mutation 58.90%); -4 issue body can exceed GitHub's 65,536-char limit; -4 SC-002 unverified (T010 open); -3 red run failed on import, not on asserted behaviour; -2 docs drift (contract table, plan, Draft status, task ids).

## Follow-up, 2026-12-08: T010 closed

Finding 3 (SC-002 unverified) is resolved. Two full-size runs on `main` after the log trim (`reportTests`, `reportMutants` and `logTests` off) both passed with a mutation job log under the 800-line target:

| Run | Commit | Log lines | Notes |
|---|---|---|---|
| 47831198553 (workflow_dispatch) | 87dafc8 | 489 | 228 are Stryker progress ticks |
| 48012563966 (workflow_dispatch) | 6db0519 | 583 | `mutation-report` artifact uploaded |

Before the change the log was about 3,000 lines (run 47642828795). No per-test lines or survivor diffs remain, and the score table is present.
