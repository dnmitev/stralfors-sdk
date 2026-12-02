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

Links: research R6; constitution II; plan Project Structure.
