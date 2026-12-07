---
description: "Task list for EDI Catalog Search (003-edi-catalog-search)"
---

# Tasks: EDI Catalog Search

**Input**: Design documents from `specs/003-edi-catalog-search/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/public-api.md](contracts/public-api.md), [quickstart.md](quickstart.md)

**Tests**: Required (constitution V). In every phase the **test-writer** completes the "Tests"
tasks and commits `test(phase-NN)` (red, `test/**` only), then the **implementer** completes the
"Implementation" tasks and commits `feat(phase-NN)` (green, never touching `test/**`), then the
**phase-auditor** writes `specs/003-edi-catalog-search/audits/phase-NN.md` (GO / ATTENTION / NO-GO)
where an audit task is listed, then the **adr-writer** records decisions (ADR 0023). Every test
name starts with the spec id it pins (FR-, SC-, Story n #m) and, where relevant, its drift id
(`D-CATALOG-…`, `D-ROUTE-404`).

**Delivery**: one pull request (T054) carries the whole feature; phases are commit groups with their own audit, not separate merges. The API report is refreshed at the end of every phase that changes exports (T017, T027, T043) so no checkpoint leaves it stale.

**Organization**: Phases follow the plan's delivery order (plan C1 = phases 2, C2 = phases 3 to 5,
C3 = phases 6 and 7). Observations the plan called C0 are already made (research R4, R4b, R13);
the two still open are phase 1 maintainer tasks. `NN` in commit scopes (`phase-NN`, as in ADR 0023) is the phase number.

**Working copy**: all work happens in the worktree `.claude/worktrees/003-edi-catalog-search`.
Set `SPECIFY_FEATURE_DIRECTORY=specs/003-edi-catalog-search` for speckit scripts. Never use bare
`git stash` (the stack is shared across worktrees); use WIP commits.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 organisation route, US2 address route, US3 errors/cancellation/privacy, US4 reachability helper; setup, foundational and polish tasks have none
- **(maintainer)**: needs the maintainer's access or decision; the agent only prepares it
- `data-model.md Entity.field` citations point at the canonical constraint; tasks restate nothing unless they narrow it

---

## Phase 1: Setup (phase-01, gates and open observations)

**Purpose**: a known-green starting point, release bookkeeping, and the two observations that are
still missing.

- [X] T001 Run `npm ci && npm run typecheck && npm run lint && npm test` in the worktree and record that all pass before any change (quickstart §1)
- [X] T002 [P] Create the Changesets entry `.changeset/catalog-route-selection.md`: minor bump of `@dnmitev/stralfors-sdk`, text "Add EDI Catalog Search: `client.catalog.routeForOrganization` and `routeForAddress`, closed value lists with explanations, and the `routeReachability` helper" (plan R11)
- [X] T003 [P] Add `src/catalog/checks.ts`, `src/catalog/api.ts`, `src/helpers/catalog-map.ts` and `src/schemas/catalog.ts` (the null-to-absent and `routes` default logic is response mapping) to the `mutate` list in `stryker.config.json` (constitution V core modules; plan Constitution Check V)
- [X] T004 (maintainer) Probe the **addresses** operation with placeholder values, as was done for companies, and send status and message only: a valid `code` with `address=string` (expect the empty-selection shape), an invalid `code` (expect the ICD 400), `directories=NOPE`. Record results in research.md R4b as "addresses operation" rows; if the shape differs from companies, update spec FR-048/FR-049 and data-model.md `RouteSelection` before phase 2 starts
- [X] T005 (maintainer) Probe `TIEKE` inside `directoryOrder` on the companies operation (`directories=TIEKE&directoryOrder=TIEKE`, placeholder organisation number) and send status and message only. Record in research.md R5: accepted means `D-CATALOG-ORDER-VALUES` is not needed; refused means it is, and phase 7 writes it. Until answered the SDK accepts all six names everywhere (Principle IV)
- [X] T006 (maintainer) **Gate before any story code**: decide the constitution PATCH 1.5.2 proposed in plan.md Complexity Tracking. Phase 3 (the API task) puts the organisation number and address in the URL, which the Security and data handling rule forbids until amended. If accepted, update that bullet in .specify/memory/constitution.md ("where the vendor API offers no body alternative, identifiers travel in the query and are covered by redaction canaries"), bump **Version** to 1.5.2 and **Last Amended** in this PR, and record the acceptance in plan.md. If declined, stop: the plan needs a different design (or an ATTENTION acceptance in writing, Governance) before phase 3 starts

**Checkpoint**: baseline green; T004 answered; the constitution gate decided (T005 may stay open and only affects a drift entry).

---

## Phase 2: Foundational (phase-02, plan C1: constants, types, schema, query arrays, error mapping)

**Purpose**: everything every story relies on. **⚠️ No story work starts before this phase is audited.**

### Tests (test-writer, commit first, must fail)

- [X] T007 [P] Write test/unit/constants-catalog.test.ts: `CATALOG_DIRECTORIES` is exactly `PEPPOL, NEA, NEMHANDEL, INFOLINK, TIEKE, KIVRA` and `CATALOG_DOCUMENT_TYPES` is `INVOICE` (data-model.md Value lists); `CATALOG_SCHEME_CODES` is exactly `0007, 0088, 0192, 0184, 0037, 0213, 0060, 9908, 9925`; every member of each list has an entry in `CATALOG_DIRECTORY_INFO` / `CATALOG_SCHEME_CODE_INFO` with non-empty `name` and `description`; the `NEA` description says the vendor gives no explanation; `INFOLINK` is described as the vendor's internal directory; lists and info objects are frozen; `ENDPOINTS.catalog.company` and `.address` equal the two paths in data-model.md (FR-046, research R13)
- [X] T008 [P] Write test/unit/query-arrays.test.ts for `withQuery`: an array value is appended once per item in order (`directories=PEPPOL&directories=NEMHANDEL`), an empty array and `undefined` are omitted, a caller-joined comma value is written as `%2C`, and scalar behaviour is unchanged (FR-045, research R2; observed accepted by the API)
- [X] T009 [P] Write test/unit/catalog-schema.test.ts for the response schema (data-model.md RouteSelection.preferredRoute, RouteSelection.routes, RouteSelection.error, CatalogRoute.directory, CatalogRoute.infolink, InfolinkRoute): the observed no-match body (`preferredRoute: null`, `routes: []`, `error: null`) parses to a selection with no `preferredRoute` property and `error: null` kept; a synthetic found route with an `infolink` parses with unknown extra fields kept; `routes: null` or missing becomes `[]`; an unknown `directory` string is kept; every route field is optional; a non-object answer fails (`D-CATALOG-NO-MATCH-200`, `D-CATALOG-ERROR-FIELD`, FR-048)
- [X] T010 [P] Write test/unit/errors.catalog.test.ts for `mapHttpError`: for an operation named `catalog.routeForOrganization` a 400 with a `compositeFault` body (no `paramValues`) is `bad_request`, status kept, `retryable` false; a message containing the phrase `ICD code not valid` (any case) gives `fields: ['code']`, any other message gives `fields: []`; the vendor message and `faultCode` are absent from enumerable properties, `JSON.stringify` and `util.inspect`; the same body for an Omni operation stays `validation_failed` (no regression); a non-JSON 404 is `route_not_found` (`D-ROUTE-404`); a planted organisation number inside a vendor message never appears in any rendering (`D-CATALOG-ERROR-SHAPE`, `D-CATALOG-ICD-CODE`, FR-049, FR-050)
- [X] T011 [P] Write test/types/catalog-constants.test-d.ts: `CatalogDirectory` and `CatalogDocumentType` are the exact literal unions of their lists, `CatalogSchemeCode` is the exact union of the scheme codes, and `RouteSelection` is equal to the type inferred from the response schema in src/schemas/catalog.ts (constitution II equality rule; data-model.md RouteSelection)

### Implementation (implementer, makes T007 to T011 pass)

- [X] T012 Add to src/constants.ts: `ENDPOINTS.catalog` (`company`, `address`), `CATALOG_DIRECTORIES`, `CATALOG_DIRECTORY_INFO` (name, description, optional country; only documented or public facts, `NEA` stating the vendor gives no explanation), `CATALOG_DOCUMENT_TYPES`, `CATALOG_SCHEME_CODES` and `CATALOG_SCHEME_CODE_INFO` (the nine observed codes; the four least certain descriptions `0213`, `0060`, `9908`, `9925` are verified against the public ICD register first, otherwise "ICD code accepted by the API"), with types `CatalogDirectory`, `CatalogDocumentType`, `CatalogSchemeCode`, in the style of `INVOICE_TYPE_CODE_INFO` (data-model.md Value lists, FR-046, research R13)
- [X] T013 [P] Create src/types/catalog.ts with `CatalogOrganizationQuery`, `CatalogAddressQuery`, `RouteSelection`, `CatalogRoute`, `InfolinkRoute` per data-model.md (CatalogQueryBase.code, CatalogQueryBase.documentTypes, CatalogQueryBase.directories, CatalogQueryBase.directoryOrder, CatalogQueryBase.sender, CatalogQueryBase.tenantId, CatalogOrganizationQuery.organizationNumber, CatalogAddressQuery.address, RouteSelection.preferredRoute, RouteSelection.routes, RouteSelection.error, CatalogRoute.directory, CatalogRoute.address, CatalogRoute.format, CatalogRoute.code, CatalogRoute.infolink, InfolinkRoute.address, InfolinkRoute.messageType); the query `code` typed `CatalogSchemeCode | (string & {})`, `directory` typed `CatalogDirectory | (string & {})`; `CatalogRoute.code` stays a plain `string` (only the query `code` is the open scheme-code type); every export has a doc comment
- [X] T014 [P] Create src/schemas/catalog.ts: lenient `z.looseObject` schema for `RouteSelection` and `CatalogRoute` (all fields optional, `null` `preferredRoute` becomes absent, `routes` defaults to `[]`, `error` kept as received), typed against the public types as in src/schemas/tracking.ts (data-model.md RouteSelection.preferredRoute, RouteSelection.routes, RouteSelection.error, CatalogRoute.directory, CatalogRoute.address, CatalogRoute.format, CatalogRoute.code, CatalogRoute.infolink, InfolinkRoute.address, InfolinkRoute.messageType)
- [X] T015 [P] Extend `withQuery` in src/omni/documents.ts so a `string[]` value is appended once per item and an empty array is omitted; keep the scalar signature working for omni and tracking callers (FR-045, research R2)
- [X] T016 [P] Make `mapHttpError` in src/errors/map.ts map a 400 to `bad_request` (not `validation_failed`) when `ctx.operation` starts with `catalog.`, setting `fields: ['code']` only when the vendor message matches `/ICD code not valid/i`; add `// ponytail:` noting the operation-prefix scope and the audit question of generalising to "faults without paramValues" (research R4b)
- [X] T017 Export the catalog constants and types (not yet `CatalogApi`) from src/index.ts with doc comments, then run `npm run api:update` and commit the report diff (FR-046, constitution II)
- [X] T018 Add the drift entries phase 2 cites to docs/drift.md in the existing format (documented, observed, SDK handling, tests, check): `D-CATALOG-NO-MATCH-200`, `D-CATALOG-ERROR-FIELD` (non-null values marked unverified), `D-CATALOG-ERROR-SHAPE`, `D-CATALOG-ICD-CODE`, `D-CATALOG-ORDER-INVALID`, `D-CATALOG-DIRECTORIES-INVALID` (the last two are cited by the phase 3 check tests); generic facts only, no values, no vendor correspondence, shapes described not quoted (constitution I and VII, FR-052); the drift id check of ADR 0021 must pass
- [X] T019 Phase audit: the phase-auditor writes specs/003-edi-catalog-search/audits/phase-02.md (traceability to FR-045, FR-046, FR-048, FR-049, and the six drift entries of FR-052; TDD and role evidence from commit history; gates; constitution III on the mapping change; answers the research R4b audit question)

**Checkpoint**: `npm test`, `npm run test:types` and `npm run typecheck` pass; audit GO or accepted ATTENTION.

---

## Phase 3: User Story 1 - Select a route for a company by organisation number (Priority: P1) 🎯 MVP

**Goal**: `client.catalog.routeForOrganization(query)` returns a typed `RouteSelection`.

**Independent Test**: integration test against the local mTLS test server (quickstart §6); no vendor call.

### Tests for User Story 1 (test-writer, commit first, must fail)

- [X] T020 [P] [US1] Write test/unit/catalog-checks.test.ts for the local checks (FR-047, SC-013): a missing, blank or non-string `code`; a `code` that is not exactly four digits (`abcd`, `00070`, `77775555`, ` 0007` with a space, never trimmed) names `code` (data-model.md CatalogQueryBase.code, `D-CATALOG-ICD-CODE`); each of the nine known codes passes; a blank or non-string `organizationNumber` names that field (data-model.md CatalogOrganizationQuery.organizationNumber); an entry outside the closed list names `directories` or `directoryOrder` (data-model.md CatalogQueryBase.directories, CatalogQueryBase.directoryOrder, `D-CATALOG-DIRECTORIES-INVALID`, `D-CATALOG-ORDER-INVALID`); an entry outside the document types names `documentTypes` (data-model.md CatalogQueryBase.documentTypes); both identifiers or neither names both; empty arrays pass; the error is `request_invalid` carrying field names only, never values; `sender` and `tenantId` are never checked (data-model.md CatalogQueryBase.sender, CatalogQueryBase.tenantId) **Carried from phase-02 audit (finding 5)**: also add `D-CATALOG-ICD-CODE`, `D-CATALOG-ORDER-INVALID`, `D-CATALOG-DIRECTORIES-INVALID` to `COVERED_ELSEWHERE` in test/unit/omni-checks.test.ts with test titles containing `request_invalid` and `passes`/`accepted`
- [X] T021 [P] [US1] Write test/integration/catalog.test.ts (organisation operation, local mTLS server from test/helpers/server.ts, synthetic values only): the request line is `GET /rest/edi/v1/catalog/routeselector/companies`; defaults send `documentTypes=INVOICE`; `directories` repeat; `directoryOrder` arrives as `PEPPOL%2CINFOLINK`; headers are `Accept: application/json` and a bearer token and no cookie; the observed no-match body resolves to an empty selection and nothing throws (Story 1 #4, FR-049); a synthetic found route is returned typed with unknown fields kept (Story 1 #1 to #3); a local check failure sends zero requests (SC-013); a 401 is replayed once with a fresh token (FR-044); a 403 is `forbidden` with the status kept (Story 3 #1)
- [X] T022 [P] [US1] Write test/property/catalog.property.test.ts (seeded generators, as test/property/errors.property.test.ts): the checks never throw anything but `request_invalid` on arbitrary input; no four-digit code with valid lists and a non-blank identifier is ever rejected; the schema never throws on arbitrary JSON values (it returns a selection or a `schema` failure); planted identifiers never appear in a thrown error's renderings (constitution V property rule)
- [X] T023 [P] [US1] Write test/types/catalog.test-d.ts: `client.catalog.routeForOrganization` returns `Promise<RouteSelection>`; `@ts-expect-error` for a query with both `organizationNumber` and `address`, with neither, with `documentTypes: ['PAYSLIP']`, with `directories: ['NOPE']`; a four-digit string outside `CatalogSchemeCode` still type-checks; the `opts` argument is `CallOptions`; a caught catalog error narrows by `kind` (`bad_request` exposes `fields`, `request_invalid` exposes `fields`, `forbidden` exposes `status`) and a `switch` over `kind` is exhaustive (contracts/public-api.md; constitution II)

### Implementation for User Story 1 (implementer, makes T020 to T023 pass)

- [X] T024 [US1] Create src/catalog/checks.ts with `checkOrganizationQuery(query, operation)` throwing `request_invalid` with field names only, per data-model.md (CatalogQueryBase.code, CatalogQueryBase.documentTypes, CatalogQueryBase.directories, CatalogQueryBase.directoryOrder, CatalogOrganizationQuery.organizationNumber); code shape rule `^\d{4}$` on the exact string cited to `D-CATALOG-ICD-CODE`; no check on `sender`, `tenantId` (FR-047) **Carried (finding 5)**: set `check: automatic` and the `tests:` lines for the three drift entries above in docs/drift.md once T020 lands (they are interim `mapping`/`none` since phase 2)
- [X] T025 [US1] Create src/catalog/api.ts with `CatalogApi` and `catalogApi(request)` implementing `routeForOrganization`: check, apply the `['INVOICE']` default, build the query with `withQuery` (`directories` and `documentTypes` as arrays, `directoryOrder` comma-joined, optional `sender`, `tenantId`), call `request({ operation: 'catalog.routeForOrganization', method: 'GET', path, schema })` (FR-044, FR-045, contracts/public-api.md Wire mapping) **Carried (finding 6)**: join `directoryOrder` with commas before `withQuery` (it repeats any array key); T021 pins it
- [X] T026 [US1] Add `catalog: CatalogApi` to `StralforsClient` and `createClient` in src/client.ts (`catalog: catalogApi(request)`) with a doc comment like the other groups (FR-044)
- [X] T027 [US1] Export `CatalogApi` from src/index.ts with a doc comment, then run `npm run api:update` and commit the report diff (contracts/public-api.md)

**Checkpoint**: Story 1 works end to end on the local server; MVP scope.

---

## Phase 4: User Story 2 - Select a route for an electronic address (Priority: P1)

**Goal**: `client.catalog.routeForAddress(query)`, same answer type, same checks.

**Independent Test**: as Story 1 against the addresses path.

### Tests for User Story 2 (test-writer, commit first, must fail)

- [X] T028 [P] [US2] Write test/integration/catalog-address.test.ts: the request line is `GET /rest/edi/v1/catalog/routeselector/addresses` with the `address` parameter; the shared query rules behave as for companies; a `directoryOrder` containing `TIEKE` is sent (Story 2 #2); the answer shape matches Story 1 (Story 2 #1); if T004 found a different no-match shape, the test pins that shape instead
- [X] T029 [P] [US2] Write test/unit/catalog-checks-address.test.ts: a blank or non-string `address` names `address` (data-model.md CatalogAddressQuery.address); the code, list and both-or-neither rules apply as in T020 (FR-047)
- [X] T030 [P] [US2] Write test/types/catalog-address.test-d.ts: `routeForAddress` returns `Promise<RouteSelection>`; `@ts-expect-error` for a query carrying `organizationNumber`, or both identifiers (contracts/public-api.md)

### Implementation for User Story 2 (implementer, makes T028 to T030 pass)

- [X] T031 [US2] Add `checkAddressQuery` to src/catalog/checks.ts sharing the common rules of T024 (data-model.md CatalogAddressQuery.address)
- [X] T032 [US2] Add `routeForAddress` to src/catalog/api.ts using `ENDPOINTS.catalog.address` and operation name `catalog.routeForAddress` (FR-044)

**Checkpoint**: both operations work independently and together.

---

## Phase 5: User Story 3 - Errors, cancellation and privacy (Priority: P2)

**Goal**: typed errors, `AbortSignal` and the event hook behave like the other groups; no identity values leak.

**Independent Test**: error-kind table tests and canaries over both operations.

### Tests for User Story 3 (test-writer, commit first, must fail)

- [X] T033 [P] [US3] Write test/unit/catalog-canary.test.ts: with planted organisation number, address, `sender` and `tenantId` (visibly fake, also echoed inside a server fault message), every error produced by both operations (400 ICD, 400 generic, 401, 403, 404 non-JSON, 429, 500, schema failure, local `request_invalid`) shows none of them under spread, `Object.assign`, `JSON.stringify` and `util.inspect`, and the `onEvent` event carries the operation name and status but no path, query or value (Story 3 #2, #4, FR-050, SC-014)
- [X] T034 [P] [US3] Write test/integration/catalog-errors.test.ts: a 400 `compositeFault` answer is `bad_request` with `fields: ['code']` for the ICD message (Story 3 #5); 401, 403, 429 with `Retry-After`, 5xx and a connection reset map to `auth`, `forbidden`, `rate_limited`, `upstream` with the retryable flags of `ERROR_KINDS`; an `AbortSignal` aborted mid-call rejects with `cancelled` (Story 3 #3); a non-null `error` field in a 200 answer is kept and does not throw (FR-049, `D-CATALOG-ERROR-FIELD`)
- [X] T035 [P] [US3] Write test/property/catalog-leak.property.test.ts: for arbitrary server fault bodies embedding the planted values, no catalog error rendering reveals them (constitution V, SC-014) **Carried (finding 7)**: the property tests must exercise the catalog error branch (existing error properties only use `omni.invoices.send`)

### Implementation for User Story 3 (implementer)

- [X] T036 [US3] Make T033 to T035 pass; change src only where a test fails (expected: `src/catalog/api.ts`, `src/errors/map.ts`, `src/transport/request.ts` untouched unless a canary shows a leak); record any change and its reason in the commit message
- [X] T037 [US3] Run `npx stryker run` for the three catalog modules and the changed error mapper writing the report to `reports/mutation/` (git-ignored, as the existing mutation run) and quoting the score in the commit message for the auditor to read; the audit file stays auditor-owned (ADR 0023); surviving mutants in `src/catalog/checks.ts` are reported to the test-writer for new tests, never fixed in src (constitution V, threshold 80%)
- [X] T038 Phase audit: the phase-auditor writes specs/003-edi-catalog-search/audits/phase-05.md covering phases 3 to 5 (traceability, TDD evidence, role separation, canaries, mutation score, gates, constitution III and IV, the Security and data handling deviation)

**Checkpoint**: Stories 1 to 3 pass; audit GO or accepted ATTENTION.

---

## Phase 6: User Story 4 - Reachability helper (Priority: P3)

**Goal**: pure `routeReachability(selection)` in `/helpers`.

**Independent Test**: pure function tests on synthetic selections.

### Tests for User Story 4 (test-writer, commit first, must fail)

- [X] T039 [P] [US4] Write test/unit/catalog-map.test.ts: a selection with `preferredRoute` is `{ reachable: true, source: 'preferred', directory, format, address }` plus `infolink` when present; routes without a preferred route use the first route with `source: 'first-route'`; an empty selection, an empty object and a selection whose only content is a non-null `error` are `{ reachable: false }`; garbage input (null, strings, arrays) never throws and is `{ reachable: false }` (Story 4 #1, #2, FR-051, research R8; data-model.md Helper result)
- [X] T040 [P] [US4] Write test/types/catalog-map.test-d.ts: `routeReachability` takes `RouteSelection` and returns the exact `Reachability` union, narrowable on `reachable`; it is exported from the helpers entry point only (data-model.md Helper result; constitution II)

### Implementation for User Story 4 (implementer, makes T039 and T040 pass)

- [X] T041 [US4] Create src/helpers/catalog-map.ts with `Reachability` and `routeReachability` (pure, no I/O, never throws) per research R8 and data-model.md Reachability.reachable, Reachability.source, Reachability.directory, Reachability.format, Reachability.address, Reachability.infolink, with doc comments
- [X] T042 [US4] Re-export `routeReachability` and `Reachability` from src/helpers.ts (FR-051)
- [X] T043 [US4] Run `npm run api:update` and review the diff of the API reports for additions only; commit the updated report files (constitution II; SC-015)

**Checkpoint**: all four stories pass; API report shows additions only.

---

## Phase 7: Polish and cross-cutting (phase-07, plan C3: records, docs, drift, live probe)

**Purpose**: the public records and tooling the constitution requires. Docs and scripts are
implementer files; ADR and diagram belong to the adr-writer.

- [X] T044 [P] Add the remaining drift entries to docs/drift.md (the six phase 2 entries already exist) in the existing format (documented, observed, SDK handling, tests, check): `D-CATALOG-TENANT-OPTIONAL`; add `D-CATALOG-ORDER-VALUES` only if T005 showed a refusal; generic facts only, no values, no vendor correspondence (constitution VII, FR-052); check that every id is cited by a test name or file
- [X] T045 [P] Write docs/guides/catalog.md with compiled examples: route by organisation, route by address, choosing directories (with `CATALOG_DIRECTORY_INFO`), picking a scheme code (with `CATALOG_SCHEME_CODE_INFO`, open type), reading an empty selection, `routeReachability`, error handling by `kind`, checking `catalogsearch.read` through `client.scopes()`; warn that gateways and proxies may log URLs because the vendor takes identifiers in the query string; mark found-route fields and a non-null `error` as unverified; examples use fake values only; the route-by-organisation example is at most six lines including the call and the result check (SC-012, FR-052)
- [X] T046 [P] Add the catalog group and guide link to README.md operation overview (plan R11)
- [X] T047 [P] Add the `catalog.route` pair (`edi_catalog_search`, `SelectedRoute`, `RouteSelection`, no SDK-only fields) to the `PAIRS` list in scripts/contract-drift.ts and record accepted differences (the undeclared `error` field, nullable `preferredRoute`) in scripts/contract-drift.baseline.txt only if the run reports them; verify the portal spec name resolves (SC-016, research R9)
- [X] T048 [P] Extend scripts/live-check.ts with the opt-in catalog probe: `--catalog-code`, `--catalog-organization` or `--catalog-address`, and `--catalog-probe-codes <list>` (reads accepted and refused four-digit codes off 200 versus 400); prints status, route count, directory names and error kinds only, never values; inputs come from arguments or environment, never committed (FR-052, ADR 0045; live check stays local)
- [ ] T049 [P] (adr-writer) Write docs/adr/0046-catalog-no-match-and-query-identifiers.md (no-match as an empty 200 selection, `error` kept as received, catalog 400 as `bad_request` scoped by operation, identifiers in the query string) and add it to docs/adr/README.md; add docs/diagrams/catalog-route-selection.md (Mermaid: query, local checks, request, answer, selection or error); no edits to src/ or test/
- [ ] T050 Refresh the demo deck with the `update-demo-slides` skill so it names the catalog group, and run `npm run slides:check`; skip only if the maintainer defers the deck to the release PR (plan R11)
- [ ] T051 Run every quickstart.md scenario that does not need credentials: §1 gates, §2 property tests, API report, package check and type coverage, §3 `npm run docs:check` and `npm run safety`, §5 contract drift, §6 acceptance walk-through, and `npm run test:consumers` (the consumer matrix, a required gate); fix only what fails and record the output summary (constitution V: proof before done)
- [ ] T052 (maintainer) Run quickstart §4 with real access once (`--catalog-code`, `--catalog-organization`, `--catalog-probe-codes`); confirm the output has shapes and counts only; any found-route or non-null `error` sample is described to the agent as key names only so `D-CATALOG-ERROR-FIELD` and the guide can drop their "unverified" marks
- [ ] T053 Final phase audit: the phase-auditor writes specs/003-edi-catalog-search/audits/phase-07.md for the whole feature (spec traceability FR-044 to FR-052 and SC-012 to SC-016, TDD and role separation via `npm run commit-roles`, gates, constitution I to VII, over-engineering check, open items from T004, T005, T006, T052)
- [ ] T054 Open the pull request: title `feat: EDI Catalog Search`, body states the principles touched (II, III, IV, VI, VII and the Security and data handling deviation), links this spec, lists audit verdicts and the Changesets entry; branch name per plan R12

---

## Dependencies and execution order

- Phase 1 first; the constitution gate (T006) blocks every task that puts identifiers in a URL (phase 3 onward); T004 blocks phase 2's assumption that both operations share one answer shape (the others in phase 1 do not block).
- Phase 2 blocks phases 3 to 6 (constants, types, schema, query arrays, error mapping). Its audit (T019) gates the story phases.
- Phase 3 (US1) is the MVP. Phase 4 (US2) needs T024 to T026 (shared checks and API file); Phase 5 (US3) needs both operations; Phase 6 (US4) needs only the types from phase 2 and can start after T019, in parallel with phases 3 to 5 (different files: src/helpers/catalog-map.ts, src/helpers.ts).
- Phase 7: T044 to T049 can start once the behaviour they describe is green (T044 and T045 after phase 5, T048 after T026); T052 waits on the maintainer (the constitution decision is the Phase 1 gate T006); T051, T053 and T054 run last.
- Inside a phase: test-writer tasks, then implementer tasks, then audit; never reverse (ADR 0023).
- Same-file edits are sequential: src/catalog/checks.ts (T024, T031), src/catalog/api.ts (T025, T032), src/index.ts (T017, T027), src/client.ts (T026), src/constants.ts (T012).

## Parallel opportunities

- Phase 1: T002 and T003 together; T004 and T005 are the maintainer's.
- Phase 2 tests: T007 to T011 together (five new files). Implementation: T013 and T014 together after T012; T015 and T016 together (different files).
- Phase 3 tests: T020 to T023 together. Phase 4 tests: T028 to T030 together. Phase 5 tests: T033 to T035 together.
- Phases 3 to 5 and phase 6 can run in two worktree sessions' time ordering only if their commits do not touch the same files (they do not); otherwise run in order.
- Phase 7: T044 to T049 together (distinct files).

## Implementation strategy

- **MVP**: phases 1 to 3 (US1) behind the phase 2 audit; the SDK can already select a route for a company. Ship-ready only after phase 7 records (drift, guide, ADR, changeset) because the constitution makes them part of every user-visible change.
- **Increments**: US2 reuses US1's checks and API file, so it is small; US3 mostly proves behaviour that phases 2 to 4 built, and adds fixes only where a canary fails; US4 is independent.
- **Open items do not block merge** if recorded: found-route and non-null `error` shapes (T052), `TIEKE` in the companies order (T005). Both are kept-as-received or accepted-everywhere, so a surprise cannot cause a false reject.
- **Parallel sessions**: keep all of this feature in the one worktree; other sessions work in the main checkout or their own worktrees and rebase onto `main` before T054.
