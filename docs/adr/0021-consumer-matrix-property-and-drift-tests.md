# 0021. Consumer matrix, property tests and contract drift check
Status: Accepted   Date: 2026-12-02

Context: Breakage can come from packaging, from arbitrary input, or from vendor changes (FR-041).
CI may not call vendor APIs and may not commit specs (constitution I, V).

Decision: (a) `test/consumers/{esm,cjs}` install the packed tarball; CI matrix over Node 24 and
latest, TypeScript 6.0, latest 6.x and 7 (non-blocking). (b) `fast-check` property tests: parsers,
error mapping and local check never throw, never reject a value matching its pattern, never leak
planted ids. (c) `scripts/contract-drift.ts` fetches public specs into `specs-vendor/`,
compares field paths with `src/types` and nightly opens an issue listing field paths only.

Consequences: Early warning without stored credentials or committed specs.

Alternatives: Nightly live smoke test: needs stored credentials. Spec snapshots: proprietary.

Links: research R18; FR-041; constitution I, V; ADR 0001, 0004.
