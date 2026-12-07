# Implementation Plan: Nightly Run Reporting

**Branch**: `004-nightly-reporting` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

## Summary

Make the nightly run readable at a glance. Add Stryker's `json` reporter, turn it into a short
Markdown job summary (verdict, per-file score table, capped survivor list), upload the HTML+JSON
report as an artifact, quiet the console log, and open one de-duplicated issue when the mutation
job fails. No threshold or test changes.

## Technical Context

**Language/Version**: TypeScript on Node 24 (scripts run with `node x.ts`, like existing scripts)
**Primary Dependencies**: none new. Stryker 10 already installed; `gh` CLI preinstalled on runners
**Storage**: N/A (reads `reports/mutation/mutation.json`, writes `$GITHUB_STEP_SUMMARY`)
**Testing**: Vitest unit test on a synthetic fixture report
**Target Platform**: GitHub Actions `ubuntu-latest`
**Project Type**: library repo, CI tooling only (nothing under `src/`, no public API change)
**Performance Goals**: summary step < 2 s; page stays under GitHub's 1 MiB summary limit (cap lists)
**Constraints**: public-safe (constitution I); no vendor calls; no new dependency; threshold untouched
**Scale/Scope**: ~2,100 mutants, ~120 non-killed; one script (~80 lines), one workflow edit, one config edit

## Constitution Check

- I Public-Safe: report holds source lines of this public repo only; fixture is synthetic. PASS
- II Minimal runtime: zero runtime/dev dependencies added. PASS
- V Mutation testing: threshold stays 80 (break), schedule unchanged. The summary script is CI
  tooling outside the `mutate` list. PASS
- V Test-first: test-writer commits a failing fixture test before the implementer writes the script. PASS (planned in tasks)
- Workflow gates (lint, typecheck, docs, safety) apply to the new script. PASS
- Drift/Release: no changeset needed (no `src/`, `package.json` published fields, README). PASS

No violations. Re-check after design: still PASS.

## Project Structure

```text
specs/004-nightly-reporting/   spec.md plan.md research.md data-model.md quickstart.md contracts/
scripts/mutation-summary.ts           NEW  JSON report -> Markdown (pure `render()` + CLI main)
test/unit/mutation-summary.test.ts    NEW  fixture-driven
test/fixtures/mutation-report.json    NEW  synthetic, tiny
stryker.config.json                   EDIT add "json" reporter, quiet clear-text
.github/workflows/nightly.yml         EDIT summary, artifact, issue on failure
```

**Structure Decision**: single script plus workflow wiring; mirrors `contract-drift` (script + issue).

## Design

1. **Reporters**: `["clear-text","progress","html","json"]` with `clearTextReporter: { reportTests: false, reportMutants: false, logTests: false, allowColor: false }` (option names checked against the installed Stryker schema; `reportTests` is the per-test listing, the "test report" noise). Log drops from ~3,000 lines to under ~800 (survivor diffs, about 6 lines each, remain in the log; `reportMutants: false` would remove them since the summary now carries them).
2. **Summary script**: `render(report, {breakAt, top})` pure function returns Markdown; `renderFile(path, opts)` wraps it with the missing/unparseable-report fallback. CLI reads the break threshold from `stryker.config.json` (`--break` overrides), prints to stdout and the workflow writes it to `$RUNNER_TEMP/summary.md`, which is appended to `$GITHUB_STEP_SUMMARY` and reused as the issue body. Content: verdict header (score vs `break`), one-line counts, per-file table sorted by score ascending, then `<details>` per file listing `line · mutator · replacement` (top 10, "+N more"), plus a no-coverage section.
3. **Workflow**: mutation job gets `issues: write`; steps: run (id `mutation`), summary `if: always()`, artifact upload `if: always()`, issue `if: failure()` via `gh issue create`/comment with label `nightly`, found by `gh issue list --label nightly --state open`.
4. **Verdict wording**: green but with survivors shows `PASS 94.3% (break 80%) · 109 survived · 12 uncovered` so survivors are visible without being called failures.

## Complexity Tracking

None.
