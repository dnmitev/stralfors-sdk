# Feature Specification: Nightly Run Reporting

**Feature Branch**: `004-nightly-reporting`
**Created**: 2026-12-07
**Status**: Implemented (SC-002 pending a full-size run)
**Input**: "On the nightly runs in GitHub it seems I have some failing tests ... but those are all Vitest Test Report. The reporting should be improved so I know at a glance what went wrong."

## Observed problem (run 47642828795)

- The run is green: mutation score 94.30% against a break threshold of 80%.
- The only output is a ~3,000-line Stryker console log: one line per test per mutant (`~`, `✓`),
  109 `[Survived]` blocks and 12 no-coverage mutants, with the score table near the end.
- No job summary, no uploaded HTML/JSON report, no signal separating "survived mutants worth
  fixing" from "run failed". A mutation failure (score < 80) opens no issue, unlike contract drift.

## User Stories

### US1 - Know the nightly outcome at a glance (P1)
As a maintainer I open the nightly run page and see, without opening any log: pass/fail, mutation
score vs threshold, and per-file scores.
**Acceptance**: the run summary page shows a verdict line and a per-file table.

### US2 - See what survived (P1)
As a maintainer I see surviving and uncovered mutants grouped by file with line, mutator and the
changed code, worst files first, capped so the page stays readable.
**Acceptance**: summary lists survivors as `file:line mutator — replacement`, top N per file, with
a "+M more" count; full detail is in the downloadable HTML report.

### US3 - Get told when it breaks (P2)
When the score falls below the break threshold or the mutation job fails, one issue is opened (or the open
one commented) with the summary and a run link.
**Acceptance**: a failing nightly produces/updates exactly one open issue labelled `nightly`.

### US4 - Quiet logs (P3)
The console log keeps progress and the score table but not per-test lines.

## Requirements

- FR-001 Summary written to `$GITHUB_STEP_SUMMARY` even when the mutation step fails (`if: always()`).
- FR-002 Stryker also emits `json`; HTML + JSON uploaded as an artifact (14-day retention).
- FR-003 Summary generator is a dependency-free script under `scripts/`, unit-tested on a fixture
  report with synthetic data only.
- FR-004 Console reporter omits the per-test listing.
- FR-005 Issue on mutation failure, de-duplicated; contract-drift behaviour unchanged.
- FR-006 No change to thresholds (constitution V), no vendor calls, no secrets, no payloads.

## Success Criteria

- SC-001 On the run page, without scrolling or opening a log, a reader sees the verdict, total score
  and the lowest-scoring file.
- SC-002 The mutation job log is under 800 lines (was about 3,000).
- SC-003 A failing mutation job leaves exactly one open `nightly` issue after two consecutive failures.

## Open question

"Vitest Test Report" appears nowhere in the repo or in this run's checks. Assumed to be the
Stryker clear-text `reportTests` listing of every Vitest test. If it is a third-party check seen elsewhere, say where.
