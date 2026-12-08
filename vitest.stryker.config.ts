import { configDefaults, defineConfig } from 'vitest/config';

// Stryker only: unit and integration tests, minus those that never load src/ (they test dist/, scripts/
// or docs). Static mutants re-run every test, so these would only add time, never kill a mutant.
export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.ts', 'test/integration/**/*.test.ts'],
    exclude: [
      ...configDefaults.exclude,
      'test/unit/doc-examples.test.ts',
      'test/unit/mutation-summary.test.ts',
      'test/unit/slides.test.ts',
      'test/unit/version.test.ts',
    ],
  },
});
