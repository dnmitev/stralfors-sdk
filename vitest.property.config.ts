import { defineConfig } from 'vitest/config';
import { reporters } from './reporters.config.ts';

export default defineConfig({
  test: { include: ['test/property/**/*.test.ts'], passWithNoTests: true, reporters },
});
