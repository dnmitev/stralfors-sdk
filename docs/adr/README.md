# Architecture Decision Records

One decision per record. Numbers are never reused. A superseded record keeps its text and
points to its successor. Template and rules: `.claude/agents/adr-writer.md`.

| No. | Title | Status | Date |
|---|---|---|---|
| [0001](0001-hand-written-types-no-vendor-specs.md) | Hand-written public types; vendor specs never committed | Accepted | 2026-12-02 |
| [0002](0002-two-runtime-dependencies.md) | Runtime dependencies limited to undici and zod | Accepted | 2026-12-02 |
| [0003](0003-dual-esm-cjs-build.md) | Dual ESM and CommonJS build with tsup | Accepted | 2026-12-02 |
| [0004](0004-typescript-6-baseline.md) | TypeScript 6 baseline; TypeScript 7 checked but not blocking | Accepted | 2026-12-02 |
| [0005](0005-undici-mtls-agent.md) | One undici mTLS agent per client | Accepted | 2026-12-02 |
| [0006](0006-connection-reset-classification.md) | Classify connection resets by first successful response | Accepted | 2026-12-02 |
| [0007](0007-credentials-at-creation.md) | Load and validate credentials at client creation | Accepted | 2026-12-02 |
| [0008](0008-shared-token-cache.md) | Shared token cache with a single in-flight fetch | Accepted | 2026-12-02 |
| [0009](0009-explicit-call-options.md) | Explicit per-call options for cancellation and limits | Accepted | 2026-12-02 |
| [0010](0010-zod-schemas-typed-against-public-types.md) | Runtime schemas typed against hand-written public types | Accepted | 2026-12-02 |
| [0011](0011-branded-error-with-stable-kinds.md) | One branded error class with stable kinds | Accepted | 2026-12-02 |
| [0012](0012-send-never-retried.md) | Send is never retried and reports its outcome | Accepted | 2026-12-02 |
| [0013](0013-local-checks-never-reject.md) | Local checks report only certain violations | Superseded by 0033, 0034 | 2026-12-02 |
| [0014](0014-local-mtls-test-server.md) | Test against a local mTLS server with throwaway certificates | Accepted | 2026-12-02 |
| [0015](0015-quality-gate-toolset.md) | Quality gate toolset | Accepted | 2026-12-02 |
| [0016](0016-drift-record.md) | Record vendor drift as generic facts in one file | Accepted | 2026-12-02 |
| [0017](0017-letters-share-omni-module.md) | Letters share the Omni module with invoices | Accepted | 2026-12-02 |
| [0018](0018-api-info-as-health-signal.md) | API info is the health and lifecycle signal | Accepted | 2026-12-02 |
| [0019](0019-no-logging-event-hook.md) | No logging; an event hook instead | Accepted | 2026-12-02 |
| [0020](0020-docs-compiled-against-types.md) | Documentation compiled against the public types | Accepted | 2026-12-02 |
| [0021](0021-consumer-matrix-property-and-drift-tests.md) | Consumer matrix, property tests and contract drift check | Accepted | 2026-12-02 |
| [0022](0022-no-document-storage-digests-on-receipt.md) | No document storage; digests on receipt | Accepted | 2026-12-02 |
| [0023](0023-role-separated-phase-delivery.md) | Role-separated phase delivery with independent audit | Accepted | 2026-12-02 |
| [0024](0024-release-changesets-trusted-publishing.md) | Semver releases with Changesets and trusted publishing | Accepted | 2026-12-02 |
| [0025](0025-serialise-body-before-token.md) | Serialise the request body before fetching a token | Accepted | 2026-12-02 |
| [0026](0026-replay-allow-list.md) | 401 replay keyed by method and operation, failing closed | Accepted | 2026-12-02 |
| [0027](0027-json-detected-by-parsing.md) | Detect JSON by parsing the body, not by content type | Accepted | 2026-12-02 |
| [0028](0028-strict-retry-after.md) | Strict Retry-After parsing | Accepted | 2026-12-02 |
| [0029](0029-client-shape.md) | Client shape: one object per credential set, terminal close | Accepted | 2026-12-02 |
| [0030](0030-automatic-request-checks.md) | Automatic request checks before validate and send | Accepted | 2026-12-02 |
| [0031](0031-validate-throw-away-consignment-id.md) | Validate is a dry run with a throw-away consignment id | Accepted | 2026-12-02 |
| [0032](0032-send-test-flag-path-segment.md) | Send test flag is a strict path segment, never a dry run | Accepted | 2026-12-02 |
| [0033](0033-local-check-certainty-policy.md) | Local check certainty policy | Accepted | 2026-12-02 |
| [0034](0034-pattern-checks-timed-sandbox.md) | Pattern checks screened and run under a time budget | Accepted | 2026-12-02 |
| [0035](0035-lookup-pending-as-typed-result.md) | Lookup pending state is a typed result, not an error | Accepted | 2026-12-03 |
| [0036](0036-lookup-personal-data.md) | Lookup candidates stay in request bodies and out of errors | Accepted | 2026-12-03 |
| [0037](0037-lookup-mapping-helpers.md) | Lookup mapping helpers give per-candidate answers and fixed reasons | Accepted | 2026-12-03 |
| [0038](0038-wait-for-lookup.md) | waitForLookup polls a bounded number of times and returns pending at the limit | Accepted | 2026-12-03 |
| [0039](0039-tracking-redaction-split.md) | Tracking: raw operations return everything, the outcome helper copies an allow-list | Accepted | 2026-12-03 |
| [0040](0040-tracking-outcome-classification.md) | Tracking outcomes: normalised names, prefix families, last channel decides | Accepted | 2026-12-03 |
| [0041](0041-tracking-query-rules.md) | Tracking search takes exactly one key, checked at compile time and at run time | Accepted | 2026-12-03 |
| [0042](0042-cancellation-guarantees.md) | Cancellation guarantees for every async operation | Accepted | 2026-12-03 |
| [0043](0043-typedoc-property-kind-excluded.md) | API reference: every export documented, vendor document fields exempt | Accepted | 2026-12-03 |
| [0044](0044-version-injected-at-build.md) | VERSION injected from package.json at build time | Accepted | 2026-12-03 |
| [0045](0045-live-check-opt-in.md) | Live check is opt-in, TEST only, and never sends | Accepted | 2026-12-03 |
| [0046](0046-catalog-no-match-and-query-identifiers.md) | Catalog: no-match is a result, 400 is bad_request, identifiers travel in the query | Accepted | 2026-12-07 |
