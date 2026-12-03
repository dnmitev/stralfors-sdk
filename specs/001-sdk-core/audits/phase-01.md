# Phase 01 audit — ATTENTION (86)

Scope: T001..T017. Commits: test 824b155, impl e326bb6 (base ccb1ccb). Ids cited: SC-010, FR-041 (a).

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | test/unit/smoke.test.ts:10 names SC-010; test/consumers/{esm/index.mjs,cjs/index.cjs}:1 name FR-041 (a). No test without an id. |
| 2 | TDD evidence | PASS | 824b155 precedes e326bb6. Red re-run in a temp worktree at 824b155: `vitest run test/unit/smoke.test.ts` fails with "Cannot find module '../../src/index.js'". For a smoke test of the root export, an absent root module is the asserted behaviour (bootstrap phase; no package existed). Worktree removed. |
| 3 | Role separation | PASS | `git show --name-only 824b155`: test/** only, no src/**. `git show --name-only e326bb6`: no test/**. `node scripts/check-commit-roles.ts --range ccb1ccb..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0 each: lint, typecheck, test (1/1, run twice), test:types (no files, passWithNoTests), test:property (stub), build, api:check, pack:check (allowlist ok, publint "All good", attw node16/bundler all green), type-coverage (99 overall + 100 on src/index.ts, src/helpers.ts), safety (gitleaks "no leaks found", 3 commits), docs:check (stub), test:consumers (esm+cjs print 0.0.0), TS_VERSION=6.0 test:consumers (type-check ok, 6.0.3), commit-roles. `actionlint .github/workflows/*.yml` exit 0. mutation: N/A (no core module exists yet; exits 1, see findings). |
| 5 | Constitution I–VII + Security | PASS | Packed files: dist/{index,helpers}.{mjs,cjs,d.mts,d.cts}, LICENSE, README.md, CHANGELOG.md, package.json only. Runtime deps `undici`, `zod` only (package.json, lock root). No vendor spec, credentials, PEM, JWT, GUID or private names in the phase diff (grep). No logging in src/ (oxlint `no-console: error`). Description states unofficial/not affiliated; Apache-2.0. Stryker `mutate` matches constitution V core modules; threshold break 80. CI makes no vendor calls; contract-drift job has `contents: read`. Canaries, drift ids, send retry, abort: N/A (no runtime code). |
| 6 | Test quality | PASS | Smoke test asserts behaviour (exported value matches semver), not internals. Consumers assert from the packed tarball. Fake timers N/A. Two runs identical. |
| 7 | Lazy code | FAIL (minor) | Global `passWithNoTests` weakens the `test` gate; build rename workaround not marked `ponytail:`. Otherwise minimal: no dead code, stubs are the required T017 no-ops. |

Implementer open points:
- mutation "No tests were executed": accepted for phase 01 (no core module); must be green by the phase-02 audit (finding 2).
- CI YAML not run: actionlint passes locally; first PR run is the real proof (-3 below).
- attw `--profile node16`: accepted; `engines.node >=24` makes node10 resolution irrelevant, all node16/bundler cells green.
- d.mts rename post-step: accepted, works; mark it (finding 3).
- commit-role and Changesets status are PR-only in CI: accepted; pushes to main arrive through PRs, and the commit-msg hook covers local commits.

findings:
- vitest.config.ts:5: low. A global `passWithNoTests: true` lets `npm test` pass with zero tests, so a broken include glob or deleted tests stay green. fix: remove it once test/integration has tests (T027, phase 02), or scope it to the integration project until then. owner: implementer.
- stryker.config.json:4 / .github/workflows/nightly.yml:21: low. `npm run mutation` exits 1 ("No tests were found" in the dry run even though test/unit/smoke.test.ts exists), so the nightly job is red until phase 02, and test discovery across Vitest `projects` is unproven. fix: in phase 02 run `npm run mutation -- --mutate src/errors/map.ts` and confirm tests are found; if not, point `vitest.configFile` at a single-project config. owner: implementer.
- package.json:44: low. The inline `.d.ts` to `.d.mts` rename repeats the tsup entry list, and nothing marks it as a known shortcut. It breaks silently when an entry is added. fix: add a `ponytail:` note in tsup.config.ts naming the limit (entry list duplicated; drop when tsup emits `.d.mts`). owner: implementer.
- specs/001-sdk-core/tasks.md:38-39: info. T001 and T002 are not ticked. fix: tick them. owner: test-writer.

deductions: -5 red run fails on a missing module (inherent to bootstrap, but not a behavioural assertion failure); -4 mutation runner test discovery unverified; -3 CI workflows checked only with actionlint, never run on GitHub; -2 passWithNoTests weakens the test gate.
