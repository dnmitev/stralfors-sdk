---
description: "Task list for Stralfors SDK Core (001-sdk-core)"
---

# Tasks: Stralfors SDK Core

**Input**: Design documents from `specs/001-sdk-core/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Required. TDD per constitution V and the plan's Implementation workflow: in every
phase the **test-writer** agent completes the "Tests" tasks and commits `test(phase-NN)` (red),
then the **implementer** agent completes the "Implementation" tasks and commits `feat(phase-NN)`
(green) without touching `test/**`, then the **phase-auditor** writes
`specs/001-sdk-core/audits/phase-NN.md` (GO / ATTENTION / NO-GO), then the **adr-writer** records
decisions and diagrams. Every test name starts with the spec id it pins (FR-, SC-, Story n #m) and,
where relevant, its drift id (D-…).

**Organization**: Phases follow the plan's delivery order; one phase per user story in priority
order. Phase number = `phase-NN` in commits and audit files.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: user story from spec.md (US1–US7); setup, foundational and polish tasks have none
- Paths are repository-relative; layout per [plan.md](./plan.md) "Project Structure"

---

## Phase 1: Setup (phase-01, shared tooling and gates)

**Purpose**: an empty but fully gated package: every quickstart §1 command exists and passes on a
trivial export.

### Tests (test-writer)

- [X] T001 [P] Write a smoke test that imports `VERSION` from the package root and expects a semver string in test/unit/smoke.test.ts
- [X] T002 [P] Write a CommonJS and an ESM consumer project that `require`/`import` the packed tarball and print `VERSION` in test/consumers/cjs/index.cjs and test/consumers/esm/index.mjs (each with its own package.json)

### Implementation (implementer)

- [X] T003 Create package.json (name `@dnmitev/stralfors-sdk`, `type: module`, `engines.node >=24`, `license: Apache-2.0`, description "Unofficial TypeScript SDK for the Stralfors APIs; not affiliated with Stralfors", `files: ["dist", "LICENSE", "README.md", "CHANGELOG.md"]`, `sideEffects: false`, conditional `exports` for `.` and `./helpers` with separate `import`/`require` `types`), runtime deps `undici` and `zod` only, per research R6/R12
- [X] T004 [P] Create tsconfig.json (strict, TypeScript 6, `module`/`moduleResolution` NodeNext, `declaration`, target ES2023) and tsconfig.test.json, per research R7
- [X] T005 [P] Create tsup.config.ts producing dist/index.{mjs,cjs,d.mts,d.cts} and dist/helpers.{mjs,cjs,d.mts,d.cts}, per research R6
- [X] T006 [P] Create vitest.config.ts (unit + integration projects, `typecheck` for test/types/**/*.test-d.ts, coverage-v8) and vitest.property.config.ts for test/property/**
- [X] T007 [P] Create .oxlintrc.json and npm scripts `lint`, `typecheck`, `test`, `test:types`, `test:property`, `build` in package.json
- [X] T008 [P] Create api-extractor.json for both entry points writing etc/stralfors-sdk.api.md and etc/stralfors-sdk-helpers.api.md; scripts `api:check` (fails when stale) and `api:update` (SC-010)
- [X] T009 [P] Create scripts/pack-check.ts: runs `npm pack --dry-run --json`, fails on any file outside the allowlist (constitution I), then runs `publint` and `@arethetypeswrong/cli` on the tarball; script `pack:check` (SC-010)
- [X] T010 [P] Create type-coverage config and script `type-coverage` (`--strict --at-least 99`, plus 100 % for src/index.ts and src/helpers.ts exports), per research R12 (SC-010)
- [X] T011 [P] Create scripts/safety.ts: gitleaks scan, a denylist of private identifier patterns read from an untracked local file (none committed), and a check that no file under specs-vendor/ or any `*.json` OpenAPI document is tracked; script `safety`; add `.gitleaks.toml` (SC-009)
- [X] T012 [P] Create scripts/check-commit-roles.ts: rejects a `feat(phase-…)` commit touching `test/**` and a `test(phase-…)` commit touching `src/**`; wire as a commit-msg hook (scripts/setup-hooks.sh) and as a CI step, per plan "Implementation workflow"; the same scripts/setup-hooks.sh installs a pre-commit hook running `gitleaks protect --staged` (constitution I: secret scan in pre-commit and CI)
- [X] T013 [P] Create stryker.config.json (Vitest runner, `mutate` limited to core logic paths in plan, `thresholds.break: 80`) and script `mutation` (SC-008)
- [X] T014 [P] Initialise Changesets (.changeset/config.json) and add CHANGELOG.md, LICENSE (Apache-2.0), SECURITY.md and CONTRIBUTING.md skeletons (CONTRIBUTING describes the four-agent workflow)
- [X] T015 [P] Create .github/workflows/ci.yml: lint, typecheck, test, test:types, test:property, build, api:check, pack:check, type-coverage, docs:check, safety, commit-role check, Changesets status; consumer matrix job (Node 24 and latest × TypeScript 6.0, latest 6.x required, 7 `continue-on-error`) running test/consumers against the packed tarball. Gates whose scripts arrive later (`docs:check`, `test:property` before T072) start as no-op stubs created in T017 that print `not implemented yet` and exit 0; each later task replaces its stub
- [X] T016 [P] Create .github/workflows/nightly.yml: `mutation` and `contract-drift` (opens an issue listing field paths only), never committing specs-vendor/; `contract-drift` runs the stub from T017 until T112 replaces it
- [X] T017 Create src/index.ts exporting `VERSION` and src/helpers.ts (empty export) so T001–T002 pass; run every quickstart §1 command and record results in the phase receipt; also create no-op stub scripts `docs:check`, `contract-drift` and `live:check` in package.json (see T015)

### Audit and records

- [X] T018 Phase-auditor: audit phase-01 into specs/001-sdk-core/audits/phase-01.md
- [X] T019 ADR-writer: write initial ADRs 0001+ from research R1–R19 and constitution structural choices in docs/adr/, docs/adr/README.md index, and planned-view diagrams (architecture, send sequence, phase workflow) in docs/diagrams/ (Mermaid; Archify view when available; check Archify's licence notices before committing its HTML)

**Checkpoint**: gates run green on an empty package; consumer matrix passes for ESM and CJS.

---

## Phase 2: Foundational (phase-02, blocking prerequisites)

**Purpose**: errors, constants, types skeleton, credentials, mTLS agent, token source and the
request pipeline that every story uses.

**⚠️ CRITICAL**: no user story work starts before this phase has a GO audit.

### Tests (test-writer)

- [X] T020 [P] Write test/helpers/pki.ts (openssl-generated CA, server, client with encrypted key, foreign client, self-signed server, expired client) and test/helpers/server.ts (in-process `node:https` with `requestCert`, scripted routes, request log, token endpoint), per research R11
- [X] T021 [P] Write error tests in test/unit/errors.test.ts: every kind in contracts/errors.md constructs with a fixed message, `retryable` per kind (FR-025), `isStralforsError` brand works on a copy from another module instance (FR-032), `toJSON` and `util.inspect` emit only safe fields; covers the documented kind list (FR-024)
- [X] T022 [P] Write identity canary tests in test/unit/errors.canary.test.ts: planted client id, agreement id, correlation id, GUID and candidate number never appear via message, spread, `Object.assign`, `JSON.stringify`, `util.inspect` for every kind (SC-004, constitution III)
- [X] T023 [P] Write error-mapping tests in test/unit/errors.map.test.ts: 400 composite fault → `validation_failed` with ruleId/tag/path/criteria and engine-exception text flagged (Story 2 #5–#6, D-OMNI-FAULT-PARAMS); 400 problem-details → `bad_request` with fields, `$.` stripped, `dto` dropped (Story 2 #7, D-OMNI-PROBLEM-DETAILS); 404 JSON → `agreement_not_found` with `actionId` non-enumerable; 404 non-JSON → `route_not_found` (D-ROUTE-404); 409 → `conflict`; 429 seconds and date → `retryAfterMs`; 5xx/408 → `upstream`
- [X] T024 [P] Write credential tests in test/unit/credentials.test.ts covering data-model.md Credentials.cert, Credentials.key, Credentials.passphrase, Credentials.clientId, Credentials.clientSecret: path and PEM text and bytes accepted; unreadable file, wrong passphrase, key/cert mismatch, expired cert, empty id/secret → `config` (FR-001)
- [X] T025 [P] Write option tests in test/unit/config.test.ts covering data-model.md ClientOptions.environment, ClientOptions.baseUrl, ClientOptions.timeoutMs, ClientOptions.maxBodyBytes, ClientOptions.maxRequestBytes: base URLs per environment exported (FR-035), non-https override → `config`, defaults 30 000 ms and 4 MB (FR-039), non-Node runtime → `config` (FR-032)
- [X] T026 [P] Write token tests in test/unit/token.test.ts: HTTP Basic + `grant_type=client_credentials` form body; scope claim as array and as string (FR-003); opaque token uses `expires_in`; refresh margin; 400/401/403 from the token endpoint → `auth` (D-TOKEN-BASIC, D-TOKEN-GRANT-IGNORED); token fetch survives one waiter's abort
- [X] T027 [P] Write request-pipeline integration tests in test/integration/transport.test.ts against the local mTLS server: SC-006 (100 concurrent calls, one token request); 401 → evict that token only and repeat once for replayable operations, never for non-replayable (FR-002); timeout → `timeout`; body over `maxBodyBytes` → `too_large` (FR-039); foreign client cert reset before first success → `tls`, reset after a success → `upstream` (D-TLS-RESET); `onEvent` fields and absence of ids, headers and bodies (FR-027); double-encoded JSON string bodies unwrapped (FR-010); a wrong-shape body on a read → `schema` with `paths` only, no response value in message, JSON or inspect output (FR-028)
- [X] T028 [P] Write type tests in test/types/errors.test-d.ts: narrowing by `kind` yields kind-specific fields; `outcome` is `'not_sent' | 'unknown'` (FR-031)

### Implementation (implementer)

- [X] T029 [P] Implement StralforsError, kinds, brand and `isStralforsError` in src/errors/error.ts, per contracts/errors.md and research R9
- [X] T030 Implement HTTP response → error mapping in src/errors/map.ts (depends on T029), per contracts/errors.md
- [X] T031 [P] Implement constants (BASE_URLS, ENDPOINTS, OMNI_CHANNELS, LOOKUP_CHANNELS, INVOICE_TYPE_CODES, PAYMENT_MEANS_CODES, SCHEME_IDS, POSTAL_CLASSES, TEMPLATE_STANDARD_IDS, TRACKING_STATUSES, API_LIFECYCLE_STATES, ERROR_KINDS) in src/constants.ts, per contracts/public-api.md and FR-035/FR-037
- [X] T032 [P] Implement ClientOptions, CallOptions and RequestEvent types and option validation in src/config.ts, per data-model.md ClientOptions.environment, ClientOptions.baseUrl, ClientOptions.timeoutMs, ClientOptions.maxBodyBytes, ClientOptions.maxRequestBytes, ClientOptions.onEvent
- [X] T033 [P] Implement credential loading and validation in src/credentials.ts, per data-model.md Credentials.clientId, Credentials.clientSecret, Credentials.cert, Credentials.key, Credentials.passphrase and research R3
- [X] T034 Implement the undici mTLS agent in src/transport/agent.ts (depends on T033), per research R1
- [X] T035 Implement the token source in src/transport/token.ts (depends on T034), per data-model.md Token.scopes, Token.expiresAt and research R4
- [X] T036 Implement the request pipeline in src/transport/request.ts (timeout via `AbortSignal.any`, streaming size limit, replay table from contracts/public-api.md, reset classification, `onEvent`, JSON-string unwrapping) (depends on T030, T035), per research R1, R2, R5
- [X] T037 [P] Create docs/drift.md with entries D-TOKEN-BASIC, D-TOKEN-GRANT-IGNORED, D-TOKEN-SCOPES, D-TLS-RESET, D-ROUTE-404, D-OMNI-FAULT-PARAMS, D-OMNI-PROBLEM-DETAILS, D-OMNI-DOUBLE-ENCODED (generic facts only), per FR-040 and research R13. Each entry has a `check:` field (`automatic` | `rule-tree` | `mapping` | `none`) so tests can enumerate the automatic ones (SC-002)
- [X] T038 Export errors, constants and types from src/index.ts; run gates; update etc/*.api.md

### Audit and records

- [X] T039 Phase-auditor: audit phase-02 into specs/001-sdk-core/audits/phase-02.md (include mutation run on src/errors and src/transport/token.ts)
- [X] T040 ADR-writer: record error model, transport and token decisions; add token-lifecycle and error-kind diagrams in docs/diagrams/

**Checkpoint**: foundation ready; user stories may start (US1 first as MVP).

---

## Phase 3: User Story 1 - Authenticate and read API Omni metadata (Priority: P1) 🎯 MVP (phase-03)

**Goal**: create a client and read API info, channels, templates/layouts and example documents
for invoices and letters.

**Independent Test**: against the local mTLS server, create a client, list channels with and
without an agreement id, read API info, templates, layouts and an example; one token request
serves all calls; a bad certificate yields `tls` or `config`.

### Tests (test-writer)

- [X] T041 [P] [US1] Write integration tests in test/integration/omni-reads.test.ts for Story 1 #1–#7: channel list scope `client` vs `agreement` (#3), unknown channel kept and flagged (#4, FR-011), example as object and as JSON string (#6), API info lifecycle states including unknown (#7, FR-037), invoices and letters variants (FR-005), templates vs layouts
- [X] T042 [P] [US1] Write tests in test/integration/client.test.ts: `scopes()` from array and string claims (Story 1 #5), `setCredentials()` swaps without failing in-flight calls (FR-004), `close()` closes the pool
- [X] T043 [P] [US1] Write type tests in test/types/omni-reads.test-d.ts: exact result types of apiInfo, channels, templates, layouts, example for both document types (FR-030, FR-031)

### Implementation (implementer)

- [X] T044 [P] [US1] Write hand-written public types for API info, channel list, templates, layouts and the invoice/letter document (header, invoice body, letter body) in src/types/omni.ts, per data-model.md ApiInfo.status, DocumentType, DocumentHeader.channelPriority, DocumentHeader.templateParameter, DocumentHeader.sTT.externalDocId, DocumentHeader.customData and FR-036
- [X] T045 [P] [US1] Write zod schemas typed against src/types/omni.ts in src/schemas/omni.ts (lenient objects), per research R8
- [X] T046 [US1] Implement apiInfo and the read operations of `OmniDocumentApi` (channels, templates/layouts, example) for `invoices` and `letters` in src/omni/documents.ts (depends on T044, T045) (rules fetch moved to T076a per phase-03 audit)
- [X] T047 [US1] Implement `createClient`, `scopes`, `setCredentials`, `close` in src/client.ts and export from src/index.ts (depends on T046)
- [X] T048 [P] [US1] Add drift entries D-OMNI-CHANNELS-SCOPE (catalogue vs agreement) and D-OMNI-EXAMPLE-PLACEHOLDERS to docs/drift.md

### Audit and records

- [X] T049 [US1] Phase-auditor: audit phase-03 into specs/001-sdk-core/audits/phase-03.md
- [X] T050 [US1] ADR-writer: record client shape and document-type sharing (letters) decisions; update the architecture diagram

**Checkpoint**: MVP — a consumer can authenticate and read all Omni metadata.

---

## Phase 4: User Story 2 - Validate an invoice with a server dry run (Priority: P1) (phase-04)

**Goal**: automatic certain checks, then a dry run that returns success or structured violations.

**Independent Test**: validate synthetic documents against the local server: bad timestamp is
refused locally; a valid document is sent with a generated consignment id; a composite fault maps
to violations; no planted id leaks.

### Tests (test-writer)

- [X] T051 [P] [US2] Write unit tests in test/unit/omni-checks.test.ts for the automatic checks (FR-008): data-model.md SendRequest.actionId (UUID, Story 2 #1, D-OMNI-MISSING-ACTION-ID), SendRequest.consignmentId (10–50, Story 2 #2), SendRequest.document.documentHeader and body part present, DocumentHeader.timeStamp (literal Z, no ms, no offset, D-OMNI-TIMESTAMP), date fields `YYYY-MM-DD`; error names fields only; plus one test that reads docs/drift.md, enumerates every entry marked `check: automatic` and asserts each has a passing and a failing case in this file (SC-002)
- [X] T052 [P] [US2] Write integration tests in test/integration/validate.test.ts for Story 2 #3–#10: generated throw-away consignment id reported (FR-007, D-OMNI-DRYRUN-RESERVES-ID), JSON-string answer unwrapped, violations mapped, problem-details mapped, agreement not found without id leaks, PROD answer without test proof → `not_dry_run` (FR-006), letters behave the same (#10); 401 replayed once for validate (FR-002)
- [X] T053 [P] [US2] Write type tests in test/types/validate.test-d.ts: `validate` without actionId or consignmentId does not compile (FR-031)
- [X] T053a [P] [US2] Write type tests in test/types/document.test-d.ts pinning the full v2 invoice and letter document types (FR-036): every field group of the header, invoice body and letter body is typed (`not.toBeAny()` / no index signature), and the IsoDate and timestamp fields used by FR-008 have their branded or string types (phase-03 audit)

### Implementation (implementer)

- [X] T054 [P] [US2] Implement the automatic checks in src/omni/checks.ts, per data-model.md SendRequest.actionId, SendRequest.consignmentId, DocumentHeader.timeStamp and the IsoDate fields of Invoice
- [X] T055 [US2] Implement `validate` (dry-run only, throw-away consignment id, `not_dry_run` on PROD) in src/omni/documents.ts and its result schema in src/schemas/omni.ts (depends on T054), per data-model.md ValidateResult
- [X] T055a [P] [US2] Complete the hand-written v2 document types in src/types/omni.ts and remove the index signature, per FR-036 (phase-03 audit)
- [X] T056 [P] [US2] Add drift entries D-OMNI-MISSING-ACTION-ID, D-OMNI-TIMESTAMP, D-OMNI-DRYRUN-RESERVES-ID, D-OMNI-LAYERED-FAULTS, D-OMNI-ENGINE-EXCEPTION to docs/drift.md

### Audit and records

- [X] T057 [US2] Phase-auditor: audit phase-04 into specs/001-sdk-core/audits/phase-04.md (mutation on src/omni/checks.ts)
- [X] T058 [US2] ADR-writer: record automatic-check scope and throw-away-id decisions

**Checkpoint**: validate works for invoices and letters.

---

## Phase 5: User Story 3 - Send an invoice exactly once (Priority: P1) (phase-05)

**Goal**: one request per send, a receipt with attachment digests, explicit outcomes.

**Independent Test**: send, send again with the same ids, abort a third mid-flight: receipt,
`conflict`, `cancelled` with `outcome: 'unknown'`; one request per send.

### Tests (test-writer)

- [X] T059 [P] [US3] Write integration tests in test/integration/send.test.ts for Story 3 #1–#7 and SC-007: receipt on 201 with data-model.md SendReceipt.consignmentId, SendReceipt.externalDocId, SendReceipt.attachments (AttachmentDigest.filename, AttachmentDigest.sha256, AttachmentDigest.size); `conflict` without ids in message (D-OMNI-DUPLICATE-WINDOW); 400 then resend allowed; timeout/reset/5xx → `outcome: 'unknown'` + `retryable`; abort before body left → `not_sent`, after → `unknown`; 401 never replayed (`auth`, `not_sent`); `test: true` option sends to the test path (FR-035); exactly one request in every failure path; the `test` option yields exactly one `true`/`false` path segment and no query string (FR-009, FR-035; edge case "test flag")
- [X] T060 [P] [US3] Write tests in test/unit/request-size.test.ts for data-model.md ClientOptions.maxRequestBytes (FR-042): off by default; over the limit → `request_invalid` naming largest attachments, no request; the same limit applies to `validate` for invoices and letters (FR-042, phase-04 audit)
- [X] T061 [P] [US3] Write type tests in test/types/send.test-d.ts: `send` returns `SendReceipt`; send errors expose `outcome` and `attachments` (FR-031)
- [X] T062 [P] [US3] Write unit tests in test/unit/format.test.ts for FR-015 and FR-038: `formatTimestamp` gives `YYYY-MM-DDTHH:mm:ssZ` (literal Z, no ms); `pdfAttachment` returns object, sha256 and size, and its sha256 equals the receipt digest for the same bytes (Story 3 #7)
- [X] T062a [US3] Phase-05 audit gaps in test/integration/send.test.ts and test/integration/transport.test.ts: a 2xx send answer other than 201 is not a receipt (`upstream`, outcome `unknown`, FR-009); send `RequestEvent.attachments` equals the receipt digests (data-model.md RequestEvent, R19); one object referenced twice in the body; abort, timeout or token-endpoint failure during the token step gives `not_sent`; request.ts survivors

### Implementation (implementer)

- [X] T063 [P] [US3] Implement `formatTimestamp` and `pdfAttachment` (returns object, sha256, size) in src/helpers/format.ts and export from src/helpers.ts, per FR-015, FR-038 and data-model.md AttachmentDigest
- [X] T064 [P] [US3] Implement attachment digesting (SHA-256 and decoded size of every embeddedDocumentBinaryObject.value) in src/omni/attachments.ts, per data-model.md AttachmentDigest and research R19
- [X] T065 [US3] Implement `send` (no replay, body-sent tracking for outcome, receipt, `maxRequestBytes`, `test` flag path) in src/omni/documents.ts (depends on T064), per data-model.md SendReceipt and contracts/errors.md "Send outcome"; apply the same `maxRequestBytes` check in `validate` (FR-042, phase-04 audit)
- [X] T066 [P] [US3] Add drift entries D-OMNI-DUPLICATE-WINDOW (35/7 days, test-flag sends included), D-OMNI-PROD-TEST-FLAG-REAL, D-OMNI-SEND-NO-ID to docs/drift.md
- [X] T066a [US3] Accept only 201 as a send receipt (FR-009) and fix D-OMNI-SEND-NO-ID; add `attachments` to send RequestEvents; cite D-OMNI-DUPLICATE-WINDOW in src/errors/map.ts
- [X] T066b Build: emit one declaration bundle per entry point (or allow and name the shared chunk) so helpers can import public types; then make `pdfAttachment` return the contract's `EmbeddedDocumentBinaryObject` type (contracts/public-api.md); must land before phase 06 helpers

### Audit and records

- [X] T067 [US3] Phase-auditor: audit phase-05 into specs/001-sdk-core/audits/phase-05.md (mutation on src/omni/attachments.ts and the send outcome logic)
- [X] T068 [US3] ADR-writer: record send outcome model, receipt and no-storage decisions; finalise the send-sequence diagram

**Checkpoint**: P1 complete — authenticate, read, validate and send.

---

## Phase 6: User Story 4 - Read rules and validate offline (Priority: P2) (phase-06)

**Goal**: parse rule trees and check documents locally without false rejections.

**Independent Test**: parse a synthetic tree covering every criterion kind; the local check finds
exactly the planted violations and nothing for a .NET-only pattern.

### Tests (test-writer)

- [X] T069 [P] [US4] Write synthetic rule-tree fixtures covering every known criterion kind, an unknown kind, a .NET-only pattern, a backtracking pattern and a 501-character pattern in test/helpers/fixtures/rules.ts; plus a corpus of synthetic documents the recorded server behaviour accepts (invoice and letter, one per Omni channel) in test/helpers/fixtures/accepted-documents.ts
- [X] T070 [P] [US4] Write unit tests in test/unit/rules.test.ts for Story 4 #1–#2, #4: criterion classification incl. `unknown` with rule id, PascalCase → camelCase JSON path (data-model.md Rule.jsonPath), dependsOn from one-level dependencies (Rule.dependsOn), decimal-bound min/max hints suppressed (FR-012)
- [X] T071 [P] [US4] Write unit tests in test/unit/local-check.test.ts for Story 4 #3, #7, FR-013/FR-014: certain findings only; no finding for unknown kinds, uncompilable, divergent, risky or long patterns, or a match over budget; `array` mark not enforced (D-RULES-ARRAY-MARK); `localCheck` returns zero findings for every document in the accepted corpus (SC-003)
- [X] T072 [P] [US4] Write property tests in test/property/rules.property.test.ts: parser and local check never throw; never reject a value matching its compiled pattern (FR-041 part b) (FR-041 part b)
- [X] T073 [P] [US4] Write integration test in test/integration/rules.test.ts: rules request defaults `templateStandardId` to 0 (FR-016, D-RULES-TEMPLATE-HIDDEN)

### Implementation (implementer)

- [X] T074 [P] [US4] Implement Rule and Criterion types in src/types/rules.ts, per data-model.md Rule.id, Rule.tag, Rule.parameter, Rule.jsonPath, Rule.criteria, Rule.dependencyOperator, Rule.dependsOn and Criterion
- [X] T075 [US4] Implement `parseRules` and `hintsFor` in src/helpers/rules.ts (depends on T074), per research R10
- [X] T076 [US4] Implement `localCheck` with pattern safety and time budget in src/helpers/local-check.ts (depends on T075), per research R10 and data-model.md Finding
- [X] T076a [US4] Implement `rules()` on `OmniDocumentApi` for invoices and letters with `templateStandardId` defaulting to 0 in src/omni/documents.ts (depends on T074), per FR-016 (moved from T046)
- [X] T077 [US4] Export helpers from src/helpers.ts; update etc/stralfors-sdk-helpers.api.md
- [X] T078 [P] [US4] Add drift entries D-RULES-FREE-TEXT, D-RULES-CONTRACT-SPECIFIC, D-RULES-TEMPLATE-HIDDEN, D-RULES-DOTNET-PATTERNS, D-RULES-UNKNOWN-KINDS, D-RULES-ARRAY-MARK, D-RULES-DECIMAL-BOUNDS to docs/drift.md
- [x] T078a [US4] Phase-06 audit tests: Required on a letter's `TypeCode` (case-insensitive own-key presence, corpus case); dependency children skipped when the parent is absent and AnyRequired children exempt (also when expressed only in the HasDependencies criterion text); `rules()` accepts null `id`, `parameter`, `dependencies` and `rules`; `''` treated as absent for every kind except Required
- [X] T078b [US4] Fix src/helpers/local-check.ts, src/schemas/omni.ts and src/types/rules.ts for T078a, per contracts/public-api.md localCheck notes
- [X] T078c [US4] TSDoc on `rules()` and `localCheck`: cache key (environment, agreement, channel, template) and the caveat that a rules answer's channel list is not the agreement's (Story 4 #6)

### Audit and records

- [X] T079 [US4] Phase-auditor: audit phase-06 into specs/001-sdk-core/audits/phase-06.md (mutation on src/helpers/rules.ts and src/helpers/local-check.ts)
- [x] T080 [US4] ADR-writer: record the local-check certainty policy and pattern-safety decisions

**Checkpoint**: rules and offline check usable independently of US2/US3.

---

## Phase 7: User Story 5 - Find which channels can reach a recipient (Priority: P2) (phase-07)

**Goal**: plain and extended lookup with `pending` state, mapping and wait helpers.

**Independent Test**: start a plain lookup for three synthetic candidates in two channels, one
not configured; read returns pending then done; mapping gives per-candidate booleans and
`not_configured`.

### Tests (test-writer)

- [x] T081 [P] [US5] Write unit tests in test/unit/lookup-checks.test.ts for FR-018 and Story 5 #4, #8: data-model.md LookupRequest.channels, LookupRequest.candidates, ExtendedLookupRequest.candidates (referenceId unique, recipient present, known keys), LookupStarted.correlationId (UUID, any case, D-LOOKUP-ID-FORMAT); errors name top-level fields only
- [x] T082 [P] [US5] Write integration tests in test/integration/lookup.test.ts for Story 5 #1–#3, #5, #7, FR-017: plain read 404 → `{ state: 'pending' }` (D-LOOKUP-PENDING-404); extended read 400 "invalid lookup" → pending (D-LOOKUP-EXTENDED-PENDING-400); done results typed; candidates only in bodies (FR-020); starts replayed once on 401
- [x] T083 [P] [US5] Write unit tests in test/unit/lookup-map.test.ts and test/unit/wait.test.ts for Story 5 #1–#2, #6 and FR-019: matched-only → per-candidate booleans (spelling-insensitive), `not_configured` vs `error` without vendor text, failed channel not reported per candidate, missing reference ids; wait defaults 10 × 1 s with fake timers, abort, returns pending at the limit
- [x] T084 [P] [US5] Write type tests in test/types/lookup.test-d.ts: read results are a closed union of done and pending (FR-031)

### Implementation (implementer)

- [x] T085 [P] [US5] Implement lookup types and schemas in src/types/lookup.ts and src/schemas/lookup.ts, per data-model.md LookupRequest, LookupStarted, LookupRead, ExtendedLookupRequest, ExtendedLookupRead, LookupChannel
- [x] T086 [P] [US5] Implement request checks in src/lookup/checks.ts, per data-model.md LookupRequest.channels, LookupRequest.candidates, ExtendedLookupRequest.candidates, LookupStarted.correlationId
- [x] T087 [US5] Implement `lookup.start/read/startExtended/readExtended` in src/lookup/api.ts and wire into src/client.ts (depends on T085, T086)
- [x] T088 [P] [US5] Implement `mapLookup`, `mapExtendedLookup` in src/helpers/lookup-map.ts and `waitForLookup` in src/helpers/wait.ts; export from src/helpers.ts
- [x] T089 [P] [US5] Add drift entries D-LOOKUP-PENDING-404, D-LOOKUP-EXTENDED-PENDING-400, D-LOOKUP-ID-FORMAT, D-LOOKUP-MATCHED-ONLY, D-LOOKUP-NOT-CONFIGURED, D-LOOKUP-EXTENDED-PROD-ONLY to docs/drift.md
- [x] T089a [US5] Phase-07 audit tests: FR-020 trimming of start `bad_request.fields`; pending edges (non-JSON 404, other 400 text, 500 with "invalid lookup"); waitForLookup option validation, operation name and abort between read and sleep; check and mapping edge cases; pending event shape; start answer correlationId UUID
- [x] T089b [US5] Reject immediately on abort before the sleep in src/helpers/wait.ts and check the start answer's correlationId as a UUID, per T089a

### Audit and records

- [X] T090 [US5] Phase-auditor: audit phase-07 into specs/001-sdk-core/audits/phase-07.md (mutation on src/helpers/lookup-map.ts)
- [X] T091 [US5] ADR-writer: record pending-state model; add lookup lifecycle diagram

**Checkpoint**: lookup usable independently.

---

## Phase 8: User Story 6 - Track a sent document (Priority: P2) (phase-08)

**Goal**: search and history as raw typed calls, plus the outcome helper.

**Independent Test**: map synthetic answers covering each status vocabulary, a fallback from an
electronic channel to paper, and an empty result; outcomes match Story 6.

### Tests (test-writer)

- [x] T092 [P] [US6] Write unit tests in test/unit/tracking-checks.test.ts for data-model.md TrackQuery (exactly one key, Story 6 #1) (FR-021)
- [x] T093 [P] [US6] Write integration tests in test/integration/tracking.test.ts: `documents: null` → empty page (Story 6 #2, D-TT-NULL-DOCUMENTS); several documents for one invoice number (#5); raw responses complete (FR-023); the raw history keeps free text that the tracking helper masks, proving raw calls never run helpers (FR-034)
- [x] T094 [P] [US6] Write unit tests in test/unit/tracking-map.test.ts for Story 6 #3, #4, #6, #7 and FR-022/FR-023: status classes case- and whitespace-insensitive, last channel decides, channel names passed through, history free text masked, allow-list output
- [x] T095 [P] [US6] Write type tests in test/types/tracking.test-d.ts: a TrackQuery with zero or several keys does not compile (FR-031)
- [x] T095a [US6] Phase-08 audit tests: helper status masking per FR-022/Story 6 #7 (free-text statuses → `other`, single-word unknown kept, known names kept); search and history 401 then 200 → resolved, two API requests, event `method: 'GET'`, `retried: true`; whitespace-only search key → request_invalid; cite D-TT-PAPER-INVISIBLE and D-TT-IDS-NOT-FROM-SEND in test titles

### Implementation (implementer)

- [x] T096 [P] [US6] Implement tracking types and schemas in src/types/tracking.ts and src/schemas/tracking.ts, per data-model.md TrackQuery, TrackPage.documents, TrackedDocumentRaw, DocumentHistory
- [x] T097 [US6] Implement `tracking.search/history` with the XOR check in src/tracking/api.ts and wire into src/client.ts (depends on T096)
- [x] T098 [P] [US6] Implement `channelOutcome` and `trackedDocument` in src/helpers/tracking-map.ts; export from src/helpers.ts
- [x] T099 [P] [US6] Add drift entries D-TT-NULL-DOCUMENTS, D-TT-STATUS-VOCABULARIES, D-TT-CHANNEL-NAMES, D-TT-PAPER-INVISIBLE, D-TT-FALLBACK-LAST-WINS, D-TT-IDS-NOT-FROM-SEND to docs/drift.md
- [x] T099a [US6] Fix the helper status masking in src/helpers/tracking-map.ts, trim search key values in src/tracking/api.ts, cite the two drift ids in code, and name the `Test` status in D-TT-STATUS-VOCABULARIES, per T095a

### Audit and records

- [X] T100 [US6] Phase-auditor: audit phase-08 into specs/001-sdk-core/audits/phase-08.md (mutation on src/helpers/tracking-map.ts)
- [x] T101 [US6] ADR-writer: record raw-vs-helper redaction split; add tracking outcome diagram

**Checkpoint**: tracking usable independently.

---

## Phase 9: User Story 7 - Cancel any call (Priority: P3) (phase-09)

**Goal**: every operation honours an abort signal; shared token fetch continues for others.

**Independent Test**: abort every operation mid-flight against a stalled server; `cancelled`
within 100 ms; other waiters still get the token.

### Tests (test-writer)

- [x] T102 [P] [US7] Write integration tests in test/integration/cancel.test.ts for Story 7 #1–#3, FR-026, SC-005: every public operation (table from contracts/public-api.md) rejects with `cancelled` within 100 ms of abort; shared token fetch continues; send carries the right outcome

### Implementation (implementer)

- [X] T103 [US7] Close any cancellation gaps found by T102 in src/transport/request.ts, src/transport/token.ts and src/omni/documents.ts

### Audit and records

- [X] T104 [US7] Phase-auditor: audit phase-09 into specs/001-sdk-core/audits/phase-09.md
- [x] T105 [US7] ADR-writer: record the explicit-signal cancellation decision if not yet recorded

**Checkpoint**: all user stories complete.

---

## Phase 10: Polish & Cross-Cutting (phase-10)

**Purpose**: cross-story guarantees, docs, drift tooling, release readiness.

### Tests (test-writer)

- [x] T106 [P] Write property tests in test/property/errors.property.test.ts: error mapping never throws on arbitrary status/content-type/body; planted ids never reach error output (FR-041 part b, SC-004)
- [x] T107 [P] Extend test/consumers/{esm,cjs} to create a client against the local server, catch an error from each build and check `isStralforsError` across builds (FR-032) (FR-041 part a)
- [x] T108 [P] Write test/unit/doc-examples.test.ts with fixtures test/fixtures/docs/ok.md and test/fixtures/docs/broken.md: the docs checker accepts the first and fails on the second (SC-011)
- [x] T109 [P] Write unit tests in test/unit/digits.test.ts for FR-038: `digitsOnly` strips spaces and dashes from postal zones, account numbers and organisation numbers

### Implementation (implementer)

- [x] T110 [P] Implement `digitsOnly` in src/helpers/format.ts and export from src/helpers.ts, per FR-038
- [x] T111 [P] Implement scripts/check-doc-examples.ts (extract fenced ts blocks from README.md and docs/guides/*.md, compile against dist declarations) and script `docs:check` with TypeDoc `treatWarningsAsErrors`, per research R17
- [x] T112 [P] Implement scripts/contract-drift.ts (fetch public specs into specs-vendor/, compare with field paths of src/types via the TypeScript compiler API, print field paths only) and script `contract-drift`, per research R18 (FR-041 part c)
- [x] T113 [P] Implement scripts/live-check.ts (opt-in, credentials file outside the repo, read and dry-run operations only, prints shapes, counts and error kinds) and script `live:check`, per FR-033; include one letters layout read and one example read to confirm their response shapes (phase-03 audit)
- [x] T113a Contract-drift findings, tests: pin the UBL `party` wrapper on invoice parties (accountingSupplier, accountingCustomer, buyerCustomer, sellerSupplier incl. accountingContact, taxRepresentative) and letter receiver/sender parties, flat `payeeParty`; the optional vendor fields on apiInfo (description, contact, documentation), template `type.value`, plain lookup `subCustomers` and read `subCustomerId` (FR-036)
- [x] T113b Contract-drift findings, code: fix src/types/omni.ts and src/types/lookup.ts per T113a, update fixtures' expectations via the test-writer only, refresh scripts/contract-drift.baseline.txt so `contract-drift` exits 0
- [x] T114 Write README.md (install, quickstart with fake values, credentials, PROD warning, errors and resend, link to guides) per FR-030 (FR-029: test-flag sends to PROD are processed for real; validate is the only side-effect-free check)
- [x] T115 [P] Write docs/guides/sending.md (idempotency, outcomes, receipts, archiving attachments before send keyed by digest and consignment id)
- [x] T116 [P] Write docs/guides/validation.md (automatic checks, rule-tree helper, dry run)
- [x] T117 [P] Write docs/guides/lookup.md and docs/guides/tracking.md
- [x] T118 [P] Write docs/guides/logging-and-tracing.md (onEvent → logger; metric names per contracts/public-api.md with OpenTelemetry and prom-client recipes; HTTP spans via undici instrumentation)
- [x] T119 Add TSDoc to every export; generate the TypeDoc reference; run all gates, consumer matrix and `mutation`; add a Changeset for 0.1.0

### Audit and records

- [X] T120 Phase-auditor: final audit into specs/001-sdk-core/audits/phase-10.md including SC-001…SC-011 evidence table
- [X] T121 ADR-writer: refresh docs/adr/README.md index and all diagrams to "implemented"

---

## Dependencies & Execution Order

### Phase dependencies

- Phase 1 → Phase 2 → US1 (Phase 3) → US2 (Phase 4) → US3 (Phase 5).
- US4 (Phase 6), US5 (Phase 7), US6 (Phase 8) depend only on Phase 2 (+ the client shell from
  US1 T047) and may run in parallel with each other after Phase 3.
- US7 (Phase 9) runs after all operations exist (Phases 3–8).
- Phase 10 after Phase 9.
- Inside every phase: Tests (test-writer, commit) → Implementation (implementer, commit) → Audit
  → ADR. A phase merges only with GO or accepted ATTENTION.

### Story dependencies

- US1: Phase 2 only. US2: US1 (omni module). US3: US2 (checks, documents module).
- US4, US5, US6: Phase 2 + US1 client shell; independent of each other and of US2/US3.
- US7: all.

### Parallel opportunities

- Phase 1: T001–T002 together; T004–T016 together after T003.
- Phase 2 tests T020–T028 together; implementation T029, T031, T032, T033, T037 together.
- After Phase 3: Phases 6, 7, 8 in parallel (separate worktrees, separate test-writer/implementer
  pairs), each with its own audit.
- Phase 10: T106–T109 together; T110–T118 together.

## Parallel Example: User Story 5

```text
test-writer (one commit): T081, T082, T083, T084
implementer: T085 ∥ T086 ∥ T088 ∥ T089, then T087
phase-auditor: T090   adr-writer: T091
```

## Implementation Strategy

### MVP first

1. Phases 1–2 (gated empty package, foundation).
2. Phase 3 (US1): authenticate and read. **Stop and validate**: a consumer can connect and read.
3. Phases 4–5 (US2, US3): validate and send — the first consumer's core need.

### Incremental delivery

Each later phase adds one story behind its own GO audit; publish `0.x` prereleases to `next`
after Phase 5 if useful (release pipeline is a separate feature).

## Notes

- Test-writer never edits `src/**`; implementer never edits `test/**`; enforced by T012 and the
  auditor.
- Every constrained field is cited as `data-model.md Entity.field` in its implementing task.
- Synthetic data only; drift entries are generic facts (constitution I, VII).

## Phase 11: Convergence

- [x] T122 Run the full PR gate set (lint, typecheck, test:types, test:property, api:check, mutation) in .github/workflows/release.yml before `npm publish`, so a release is blocked when the mutation score is below the threshold per Constitution V (contradicts)
- [x] T123 Add type tests in test/types/ for `parseRules`, `hintsFor`, `localCheck`, `formatTimestamp`, `digitsOnly`, `pdfAttachment`, `setCredentials` and `close` (exact parameter and result types, `@ts-expect-error` misuse) per SC-010 (partial)
- [x] T124 Add type tests that compare each runtime schema's output type with its public type, remove or justify the `as unknown as` casts in src/schemas/{omni,lookup,tracking}.ts, and shape-check the nested history answer per FR-031 (partial)
- [x] T125 Map unlisted 4xx statuses (e.g. 405, 413, 415, 422) to a non-retryable kind instead of `upstream` in src/errors/map.ts and align contracts/errors.md per FR-025 (contradicts)
- [x] T126 Add src/tracking/api.ts, src/lookup/api.ts, src/omni/attachments.ts and the send-outcome logic in src/transport/request.ts to `mutate` in stryker.config.json per SC-008 (partial)
- [x] T127 Extend scripts/check-commit-roles.ts to check `feat`, `fix` and `test` subjects with or without a phase scope per plan: Implementation workflow enforcement (partial)
- [x] T128 Publish prereleases with `--tag next` in .github/workflows/release.yml when the version has a prerelease part per Constitution VI (contradicts)
- [x] T129 Name D-OMNI-CHANNELS-SCOPE, D-RULES-EXPECTED-PATTERN, D-RULES-KEY-CASING, D-RULES-PARTY-SEGMENT and D-RULES-FREE-TEXT in the matching test titles and cite D-OMNI-ENGINE-EXCEPTION in src/errors/map.ts per FR-040 (partial)
- [x] T130 Adopt fast-check for the property tests, or amend plan.md Technical Context, ADR 0021 and the constitution wording to the seeded generator, per plan: Testing decision (contradicts)
- [x] T131 Type-check the consumer projects without `--skipLibCheck` (or add a lib-check pass over dist/*.d.*ts) in scripts/test-consumers.ts per FR-041 part a (partial)
- [x] T132 Pass a tracking status through the outcome helper only on an exact `TRACKING_STATUSES` match or the single-word rule in src/helpers/tracking-map.ts per FR-022 / US6/AC7 (contradicts)
- [x] T133 Limit the test-writer and implementer agent tools to their roles, or state in plan.md that role separation relies on the commit check and the auditor, per plan: Implementation workflow (partial)
- [x] T134 Mark the `token_format` error kind as reserved in contracts/errors.md, or define when it is raised, per FR-024 (unrequested)
- [x] T135 Record the hand-published 0.1.0 as an accepted one-time exception, or amend Constitution VI, per Constitution VI (contradicts)
- [x] T136 Add `latestDocument` to src/helpers/tracking-map.ts (exported from src/helpers.ts) and type `lastChange`, `fileId`, `documentKeyId`, `deliveryTime` and `pages` in src/types/tracking.ts per FR-043, Story 6 #8, D-TT-RESEND-NEW-DOCUMENT
- [x] T137 Add D-OMNI-AGREEMENT-DEFAULT-CHANNEL, D-RULES-ACCOUNT-IBAN-DIGITS, D-OMNI-NO-COUNTRY-VALUE-CHECK and D-RULES-CREDITNOTE-DUE-DATE to docs/drift.md per FR-040
- [x] T138 Add docs/guides/countries.md (Sweden and Norway: channels per agreement, digits-only formats, no country check) and link it from README.md
- [x] T139 State in the `POSTAL_CLASSES` comment in src/constants.ts that the classes belong to `eBrevWeMail` and `WeMailNO` has none
