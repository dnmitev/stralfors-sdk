import { defineConfig } from 'tsup';

// The ESM declarations come out as .d.ts because tsup builds declarations in a worker that
// never sees `outExtension`; the `build` script renames them to .d.mts afterwards.
// ponytail: the rename step in package.json repeats the entry list below and breaks silently when an
// entry is added; keep both lists in sync, and drop the step once tsup emits .d.mts itself.
export default defineConfig({
  entry: { index: 'src/index.ts', helpers: 'src/helpers.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  target: 'node24',
  outExtension: ({ format }) => ({ js: format === 'esm' ? '.mjs' : '.cjs' }),
});
