# 0003. Dual ESM and CommonJS build with tsup
Status: Accepted   Date: 2026-12-02

Context: Consumers load the SDK from both ESM and CommonJS projects on Node.js 24 or later.
Each build needs its own type declarations (constitution II).

Decision: `tsup` builds `dist/index.{mjs,cjs,d.mts,d.cts}`. Conditional `exports` map
`import` and `require` to their own `types`. Optional helpers ship as the `./helpers`
sub-path. `sideEffects: false`. `@arethetypeswrong/cli` and `publint` check the packed tarball.

Consequences: One config, correct dual declarations. A process may load both builds, so errors
cannot rely on `instanceof` (ADR 0011).

Alternatives: `tsc` twice: extra scripts and manual `.d.cts` handling. `tsdown`: less proven.
ESM only: rejected by the maintainer.

Amended (phase 05): one JavaScript build for all entries, then one declaration-only build per
entry, so each entry's declarations are self-contained and `./helpers` can use the public types.
A single multi-entry declaration build moved shared types into a chunk outside the package
layout. tsup writes ESM declarations as `.d.ts`; the `build` script renames them to `.d.mts`. The
entry list is repeated in `tsup.config.ts` and that script and must stay in sync.

Links: research R6; constitution II; plan Project Structure; `tsup.config.ts`; audits/phase-05.md;
commit 76bd687.
