# Research: Nightly Run Reporting

## R1 What is "Vitest Test Report"?
- **Finding**: Not in the repo, workflows or the run's check list (checked run 47642828795 and its
  commit's check-runs: only `mutation` and `contract-drift`, both success). The run log is Stryker's
  clear-text reporter listing every Vitest test per mutant.
- **Decision**: treat it as that listing; flag as an open question in the spec.

## R2 Report format
- **Decision**: add Stryker `json` reporter (mutation-testing-elements schema: `files[path].mutants[]`
  with `status`, `mutatorName`, `replacement`, `location.start.line`).
- **Alternatives**: parse console text (fragile); Stryker dashboard reporter (needs token and
  external service, rejected); third-party summary action (new supply-chain dependency, rejected).

## R3 Where to show it
- **Decision**: `$GITHUB_STEP_SUMMARY` (visible on the run page, no clicks) plus artifact for the
  interactive HTML report.
- **Alternatives**: PR/issue comment every night (noise); publishing HTML to Pages (public exposure
  of nothing sensitive, but extra moving parts for little gain).

## R4 Failure signalling
- **Decision**: reuse the contract-drift pattern: `gh issue create`, but de-duplicate by label and
  comment on the open issue instead of opening a new one nightly.
- **Alternatives**: always open (spam); rely on GitHub failure emails (the current gap: nothing says why).

## R5 Log noise
- **Decision**: `reportTests:false` (the per-test listing), `logTests:false`, `allowColor:false` (names verified in the installed Stryker schema). Survivor diffs stay in the log for grep-ability.

## R6 Scripting language
- **Decision**: TypeScript run by Node 24 native type stripping, same as `scripts/*.ts`; no new deps.
