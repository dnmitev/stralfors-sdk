# 0004. TypeScript 6 baseline; TypeScript 7 checked but not blocking
Status: Accepted   Date: 2026-12-02

Context: Consumers must be able to use TypeScript 6.0 and later. TypeScript 7's native compiler
does not yet serve every type tool the gates need (API Extractor, type coverage, declaration build).

Decision: Build with TypeScript 6. Published declarations use no syntax newer than 6.0. The
consumer matrix compiles against 6.0, the latest 6.x and 7; the 7 cell is non-blocking until the
tools support it, then required. Type tests are `*.test-d.ts` run by `vitest --typecheck`.

Consequences: Wide consumer support. A follow-up is needed to make the TypeScript 7 cell required.

Alternatives: Build with TypeScript 7: breaks API Extractor or type coverage. Latest compiler only:
excludes consumers on 6.x.

Links: research R7, R18; constitution II, V.
