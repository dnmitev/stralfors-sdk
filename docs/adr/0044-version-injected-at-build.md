# 0044. VERSION injected from package.json at build time
Status: Accepted   Date: 2026-12-03

Context: The package exports `VERSION` (FR-032). A literal in source must be bumped by hand and
drifts from `package.json` once Changesets bumps the version (ADR 0024).

Decision: `tsup.config.ts` reads `package.json` and defines `STRALFORS_SDK_VERSION` for both the
ESM and CommonJS builds. `src/index.ts` exports it, and falls back to `0.0.0-dev` when the source
runs unbuilt (tests). A test compares both builds with `package.json`.

Consequences: `changeset version` is the only place a release changes the version. The test cannot
tell a hard-coded literal from an injected value while both read `0.0.0`; it becomes a real guard
after the first bump. Release step: run `npm test` after `changeset version`.

Alternatives: Import `package.json` at run time: ships the whole manifest in the bundle and needs
JSON import attributes in both formats. Literal in source: drifts.

Links: FR-032; ADR 0003, 0024; audits/phase-10.md (judged items); `tsup.config.ts`, `src/index.ts`;
commits f24fd8c, fc656e6.
