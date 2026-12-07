// Shared Vitest reporters. Vitest adds its `github-actions` reporter on its own in CI, and that
// reporter appends an untitled "Vitest Test Report" block to the job summary on every run.
// - Stryker re-runs Vitest once per mutant in worker processes; killed mutants are failing tests
//   by design, so each worker would add a red block. Keep workers on the default reporter.
// - Other runs get a title, so a summary says which suite it is (set VITEST_REPORT_TITLE per step).
import type { ViteUserConfig } from 'vitest/config';

type Reporters = NonNullable<NonNullable<ViteUserConfig['test']>['reporters']>;

export const reporters: Reporters = process.env.STRYKER_MUTATOR_WORKER
  ? ['default']
  : process.env.GITHUB_ACTIONS === 'true'
    ? ['default', ['github-actions', { jobSummary: { title: process.env.VITEST_REPORT_TITLE ?? 'Vitest Test Report' } }]]
    : ['default'];
