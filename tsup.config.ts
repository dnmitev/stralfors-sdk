import { readFileSync } from 'node:fs';
import { defineConfig, type Options } from 'tsup';

const ENTRIES = { index: 'src/index.ts', helpers: 'src/helpers.ts' };
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
// `VERSION` follows package.json, so `changeset version` is the only place a release bumps it.
const common: Options = { format: ['esm', 'cjs'], target: 'node24', define: { STRALFORS_SDK_VERSION: JSON.stringify(version) }, outExtension: ({ format }) => ({ js: format === 'esm' ? '.mjs' : '.cjs' }) };

// JavaScript for all entries in one build (a shared .mjs chunk is fine), then one declaration-only
// build per entry so each entry's declarations are self-contained: a single multi-entry dts build
// would move shared types into a `.d.ts` chunk outside the package layout.
// The ESM declarations come out as .d.ts because tsup builds declarations in a worker that
// never sees `outExtension`; the `build` script renames them to .d.mts afterwards.
// ponytail: the rename step in package.json repeats the entry list above and breaks silently when an
// entry is added; keep both lists in sync, and drop the step once tsup emits .d.mts itself.
export default defineConfig([
  { ...common, entry: ENTRIES },
  ...Object.entries(ENTRIES).map(([name, file]) => ({ ...common, entry: { [name]: file }, dts: { only: true } })),
]);
