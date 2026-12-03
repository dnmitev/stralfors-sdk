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

Amendment (phase 11): (b) property tests use seeded standard-library generators (mulberry32, see
`test/property/*.ts`), not fast-check. No extra dev dependency. A failure prints the seed and run
index so it can be replayed. Constitution 1.5.1 and plan.md carry the same wording (commit b25be8a).

Amendment (phase 10): (a) `scripts/test-consumers.ts` generates a throwaway PKI per run (the
test helper from ADR 0014) and passes it to each consumer as JSON in an environment variable, so
the packed ESM and CJS builds make a real mTLS call to a local server; no certificate is stored.
(c) `scripts/contract-drift.ts` compares 13 schema and type pairs by field path and kind. Accepted
differences live in `scripts/contract-drift.baseline.txt`; a new difference or a stale entry fails
the run. The 0.1.0 baseline has 81 entries, all SDK-only fields from the shared `DocumentHeader`
(ADR 0001 amendment, phase 04): each document type lists the other's channel metadata and template
keys. Splitting the header type would empty the baseline; not needed for 0.1.0. The nightly job
has no write access to contents and opens an issue with field paths only. Commits 3915c80,
0e29be1; audits/phase-10.md.

Links: research R18; FR-041; constitution I, V; ADR 0001, 0004.
