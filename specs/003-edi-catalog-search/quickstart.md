# Quickstart: validating EDI Catalog Search

Run from the worktree root `.claude/worktrees/003-edi-catalog-search`. See
[contracts/public-api.md](contracts/public-api.md) for the API and [data-model.md](data-model.md)
for the types. This guide only says what to run and what to expect.

## Prerequisites

```bash
npm ci
```

For scenario 4 only: maintainer credentials in the git-ignored `creds.json` and `.local/` as for
`npm run live:check`. Never in CI, never committed.

## 1. Offline gates (every phase)

```bash
npm run typecheck && npm run lint && npm test && npm run test:types
```

Expected: green. New files `test/unit/catalog-*.test.ts`, `test/integration/catalog.test.ts` and
`test/types/catalog.test-d.ts` exist and ran.

## 2. Property tests, API report, package

```bash
npm run test:property && npm run api:check && npm run pack:check && npm run type-coverage
```

Expected: green. `api:check` is kept current by running `npm run api:update` in phases 2, 3 and 6 (tasks T017, T027, T043);
the diff shows additions only (no removed or changed export).

## 3. Docs compile and public-safety

```bash
npm run docs:check && npm run safety
```

Expected: every example in `docs/guides/catalog.md` compiles; the safety scan finds no vendor
spec, identifier or denylisted string.

## 4. Opt-in live observation (phase C0, maintainer only)

```bash
npm run live:check -- --catalog-code <scheme-code> --catalog-organization <number>
npm run live:check -- --catalog-probe-codes <four-digit-codes,comma-separated>
```

Expected output: status, route count, directory names and error kinds only, no values. Record the
shapes found (no-match answer, malformed code, unknown directory, `TIEKE` in the companies order)
as drafts of `D-CATALOG-*`, then check whether any answer differs from R4 (a non-null `error`, a JSON 404). Use a company the maintainer may query; nothing from the run is committed.

## 5. Contract drift (nightly, may run locally)

```bash
node scripts/contract-drift.ts
```

Expected: exit 0 for the `catalog.route` pair, or only baseline-listed lines.

## 6. Acceptance walk-through (offline)

Against the local test server (integration tests): organisation query with defaults sends
`documentTypes=INVOICE`; `directories` repeat; `directoryOrder` is comma-joined; a blank code
throws `request_invalid` with zero requests; a 200 with `preferredRoute: null` and `routes: []` yields an empty selection; planted identifiers
do not appear in any error rendering or event. These map to Stories 1 to 3 and SC-012 to SC-014.
