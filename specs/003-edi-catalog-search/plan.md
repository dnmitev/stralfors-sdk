# Implementation Plan: EDI Catalog Search

**Branch**: `003-edi-catalog-search` (worktree branch `worktree-003-edi-catalog-search`) | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-edi-catalog-search/spec.md`

## Summary

Add the vendor's EDI Catalog Search (two read-only `GET` route-selector operations) to the typed
client as `client.catalog`, with typed queries and answers, local checks of the closed value
lists, no-match as an empty result, privacy canaries for the identifiers that must travel in the
query string, an optional reachability helper, a drift record, a guide with compiled examples, a
contract-drift pair and an opt-in live probe. No new runtime dependency, no new error kind. See
[research.md](research.md) for the decisions.

## Technical Context

**Language/Version**: TypeScript 6, ESM source, Node.js 24+ (as the rest of the repository)

**Primary Dependencies**: `undici`, `zod` (unchanged; no addition)

**Storage**: N/A

**Testing**: Vitest unit, integration (local mTLS test server), type tests (`*.test-d.ts`), property tests (seeded), Stryker for the new mapping and check modules; docs examples compiled by `docs:check`

**Target Platform**: Node.js 24+, ESM and CommonJS consumers

**Project Type**: Library (single package)

**Performance Goals**: None beyond the existing transport; one request per call

**Constraints**: No vendor calls in CI; vendor spec never committed; synthetic data only; public API additive only (minor release, `0.3.0`)

**Scale/Scope**: 2 operations, 2 query types, 1 answer type, 1 helper, about 9 drift entries

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Public-safe repository | Types hand-written from the public portal spec; no spec file committed; examples use reserved/fake codes and `example.com`-style addresses; live probe takes values from arguments, prints shapes only; Postman collection content (placeholder data) is not copied | Pass |
| II. Strict TypeScript, minimal runtime | No new dependency; new exports documented, type-tested, covered by API report; `RouteSelection` derived from zod schema and equality-tested | Pass |
| III. Typed errors without identity leaks | Existing kinds reused; organisation number, address, sender and tenant never in errors/events/inspect; canaries added for both operations. Query-string carriage is the deviation below | Pass with justified deviation (see Complexity Tracking) |
| IV. Hidden validations | Locally checked only what is certain: the closed directory and document-type lists, and `code` being four digits (every non-four-digit probe was refused; an ICD is four digits by definition). Cross-field rules (`directoryOrder` vs `directories`, KIVRA vs `tenantId`) are not documented, so no local check | Pass |
| V. Test-first, mutation | Role-separated phases (test-writer, then implementer, then audit); new `src/catalog/checks.ts`, `src/catalog/api.ts`, `src/helpers/catalog-map.ts` and `src/schemas/catalog.ts` added to the Stryker target list; CI makes no vendor calls | Pass |
| VI. Versioning and release | Additive exports, no new error kind: minor under `0.x`; Changesets entry in the PR | Pass |
| VII. Drift as generic facts | `D-CATALOG-*` entries written from observed behaviour, no vendor correspondence or customer facts | Pass |
| Security and data handling | "Personal data in requests travels only in request bodies, never in URLs": the vendor API accepts only query parameters | **Deviation, justified below; amendment 1.5.2 accepted 2026-12-07** |
| Workflow gates | Spec, plan, tasks precede work; phase audit; PR states principles touched | Pass |

**Post-design re-check (after Phase 1)**: unchanged. The design adds no dependency, no error kind
and no retry path; the only open item is the maintainer's acceptance of the query-string
deviation (a gate item, not a design unknown).

## Project Structure

### Documentation (this feature)

```text
specs/003-edi-catalog-search/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── public-api.md
├── audits/              # phase-02.md, phase-05.md, phase-07.md (phase-auditor)
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── constants.ts             # changed: ENDPOINTS.catalog, CATALOG_DIRECTORIES, CATALOG_DIRECTORY_INFO, CATALOG_SCHEME_CODES (+_INFO), CATALOG_DOCUMENT_TYPES
├── catalog/
│   ├── api.ts               # new: CatalogApi (routeForOrganization, routeForAddress)
│   └── checks.ts            # new: local checks (FR-047)
├── schemas/catalog.ts       # new: lenient zod schema for the selection
├── types/catalog.ts         # new: public query and answer types
├── helpers/catalog-map.ts   # new: routeReachability
├── helpers.ts               # changed: re-export routeReachability
├── errors/map.ts            # changed: catalog 400 is bad_request, not validation_failed (R4b)
├── omni/documents.ts        # changed: withQuery accepts string[] values (repeated parameters)
├── client.ts                # changed: catalog group
└── index.ts                 # changed: exports
test/
├── unit/catalog-*.test.ts   # new
├── integration/catalog.test.ts          # new: local mTLS server
├── types/catalog.test-d.ts              # new
├── property/catalog.property.test.ts    # new
└── helpers/fixtures/catalog.ts          # new: synthetic selections
docs/
├── drift.md                 # changed: D-CATALOG-* entries
├── guides/catalog.md        # new (compiled examples)
├── adr/0046-catalog-no-match-and-query-identifiers.md   # new
└── diagrams/                # optional: catalog route-selection flow
scripts/
├── contract-drift.ts        # changed: catalog.route pair
└── live-check.ts            # changed: opt-in catalog probe (shapes and counts only)
.changeset/<name>.md         # new: minor
.specify/memory/constitution.md   # PATCH amendment 1.5.2 (maintainer decision)
```

**Structure Decision**: One new directory `src/catalog/` mirroring `src/lookup/` and
`src/tracking/` (api + checks), with schema, types and helper in the existing per-concern
folders. The only shared-code change is letting `withQuery` repeat array values, which tracking
and omni callers do not use.

## Delivery phases (role-separated, ADR 0023)

One pull request, seven commit groups, each with test-writer, implementer and (where listed in
[tasks.md](tasks.md)) auditor steps. Plan C0 to C3 map to the task phases as shown.

| Task phase | Plan | Content | Gate evidence |
|---|---|---|---|
| 1 | C0 | Baseline gates, changeset, Stryker list, maintainer probes (addresses operation, `TIEKE` in the order), **constitution gate T006** (query-string identifiers) | decision recorded; no code before it for URL-carried identifiers |
| 2 | C1 | Constants with explanations, types, null-tolerant schema, query arrays, catalog 400 mapping, six phase 2 drift entries | failing tests first, then code, audit `phase-02` |
| 3 to 5 | C2 | Organisation route, address route, errors, cancellation, canaries, mutation run | integration tests on the local server, audit `phase-05` |
| 6 | C3 | Reachability helper, API report | pure-function and type tests |
| 7 | C3 | Remaining drift entries, guide, README, contract-drift pair, live probe, ADR, deck, final gates | docs compile, drift check, `safety`, audit `phase-07` |

The live probe script (`--catalog-probe-codes` and friends) is built in phase 7 (T048); the
observations it automates were already made by hand (research R4, R4b, R13).

## Complexity Tracking

**Maintainer decision 2026-12-07 (T006)**: PATCH 1.5.2 accepted as proposed below and applied to the constitution.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Organisation number and electronic address travel in the query string (Security and data handling: personal data only in bodies) | The vendor spec defines both operations as `GET` with query parameters only; there is no body or POST variant | Sending a POST or moving values to headers would not be understood by the API. Not offering the feature loses the main use case. Mitigation: values never reach errors, events, `inspect` or logs (canaries, FR-050); the guide warns that gateways and proxies may log URLs. The values identify companies, not natural persons, yet the rule names addresses, so a constitution PATCH (1.5.2) is proposed: "where the vendor API offers no body alternative, identifiers travel in the query and are covered by redaction canaries" |
