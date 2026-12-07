# Stralfors SDK Constitution

## Core Principles

### I. Public-Safe Repository (NON-NEGOTIABLE)

The repository is written to be published. Everything committed MUST be safe for a public audience.

- Vendor OpenAPI specifications are licensed as proprietary and MUST NOT be committed or
  published. Public types are hand-written. Specs fetched from the public developer portal into the
  gitignored `specs-vendor/` directory serve only a local drift check, never code generation.
- The published package MUST contain only an explicit allowlist of build output, licence, readme
  and changelog. A CI check packs the package and fails on any other file (for example vendor
  specs, tooling or agent configuration, local notes, test fixtures).
- The repository MUST NOT contain secrets, client certificates, private keys, passphrases, access
  tokens, decoded JWT claims, customer or organisation identifiers, agreement (action) identifiers,
  real document, consignment or correlation identifiers, API user names, employer or client names,
  or payloads captured from live calls.
- Examples, fixtures and tests MUST use synthetic data that is visibly fake (for example reserved
  test numbers, `example.com` addresses, generated UUIDs).
- A secret scanner MUST run in pre-commit and CI; a finding blocks the commit or merge.

Rationale: the SDK is intended for public release, and a single leaked credential or customer
identifier cannot be withdrawn once pushed.

### II. Strict TypeScript, Minimal Runtime

- Source is TypeScript with `strict` enabled and no `any` escaping the public API. The SDK is
  built with TypeScript 6, and its published declarations MUST work for consumers on TypeScript
  6.0 and later. TypeScript 7 is checked without blocking until the tools in this principle
  support it; then it becomes a required check.
- The package targets Node.js 24 or later and ships both ESM and CommonJS builds, each with its
  own type declarations, selected through conditional `exports`. Source is written as ESM.
- Because a process may load both builds, consumers identify SDK errors by `kind` or by an
  exported type guard that works across both builds; `instanceof` is not part of the contract.
- The SDK does not log and depends on no logging or telemetry library; it exposes an event hook
  that carries no identity data or payloads.
- Runtime dependencies are limited to `undici` (HTTP with mutual TLS) and `zod` (schema
  validation). Any further runtime dependency MUST be justified in writing in the plan of the
  feature that introduces it, naming the alternative that was rejected.
- The public API is explicit: everything exported is documented and covered by type tests.
- Typings are tested and measured, with dev-only tools:
  - Type tests (`*.test-d.ts`, run with Vitest's typecheck mode) cover every public operation:
    exact result types, narrowing of errors by `kind`, exhaustive result unions, invalid calls
    rejected at compile time (`@ts-expect-error`), and equality between public types and the
    runtime schemas they are derived from.
  - A committed public API report (API Extractor) lists every export; CI fails when it is stale,
    so every public type change is visible in review and classified under Principle VI.
  - The packed package is checked for type resolution and export correctness
    (`@arethetypeswrong/cli`, `publint`).
  - Type coverage (`type-coverage --strict`) is 100% for the public API surface and at least 99%
    overall.

Rationale: an SDK is pulled into other people's dependency trees; every dependency is attack
surface and upgrade burden for consumers.

### III. Typed Errors Without Identity Leaks

- Every failure surfaces as an SDK error (recognisable by its `kind` or the exported type guard)
  with a stable, documented `kind` string. Consumers branch on `kind`, never on message text.
- Vendor fault details that help fix a request (HTTP status, trace id, rule id, field path,
  criteria, binding-error field names) MUST be preserved in machine-readable properties.
- Identity data that vendor error bodies embed in free text (client ids, agreement ids,
  correlation ids, request or document GUIDs, organisation numbers) MUST NOT appear in error
  messages, enumerable properties, `JSON.stringify` output or `util.inspect` output. Error
  messages are fixed templates; raw vendor payloads, where kept, are non-enumerable.
- Tests MUST include canaries proving that spread, `Object.assign`, `JSON.stringify` and
  `util.inspect` of every error kind do not reveal planted identity values.

Rationale: errors end up in logs and support tickets; the vendor's error text is not safe to copy.

### IV. Hidden Validations as Client-Side Checks

- Rules the API enforces but does not document (patterns, closed value lists, date formats,
  length limits, cross-field conditions) are encoded as client-side checks and run before any
  request is sent where the rule is certain.
- A local check reports only violations it is certain of. It MUST NOT reject input the API would
  accept: when a rule cannot be evaluated with certainty (unknown criterion kind, a pattern that
  does not compile or behaves differently in JavaScript, a pattern that risks catastrophic
  backtracking), the check yields no finding and the server dry run decides.
- Each encoded rule cites the generic drift fact (Principle VII) it comes from and has a test
  with a passing and a failing synthetic example.

Rationale: late rejections are the main cost of integrating this API; false rejections are worse
than late ones.

### V. Test-First with Mutation Testing (NON-NEGOTIABLE)

- Development follows red-green-refactor with Vitest: a failing test exists before the code that
  makes it pass.
- Tests and implementation are written by different agents (or people) with separate contexts:
  the test writer commits failing tests first, the implementer then makes them pass without
  changing any test. A test the implementer believes is wrong goes back to the test writer.
- Each delivery phase ends with an independent audit that checks traceability to the spec, TDD
  evidence, role separation, the quality gates and this constitution, and records a verdict
  (GO, ATTENTION or NO-GO) with a confidence score. A phase with NO-GO does not merge; ATTENTION
  needs explicit acceptance of the listed items.
- Core logic modules (token caching, error mapping and identity redaction, request validation,
  rule parsing and local checks, lookup and tracking response mapping) are mutation-tested with
  Stryker. Transport and TLS wiring, type-only files and documentation are excluded.
- Mutation testing runs nightly and before every release, not on every pull request. A release is
  blocked when the score is below the threshold (80% at ratification) set in the configuration;
  the threshold MUST NOT be lowered without an amendment to this constitution.
- CI MUST NOT make calls to vendor API environments. Network behaviour is tested against local
  test servers (including mutual TLS with generated throwaway certificates) and recorded synthetic
  responses. A nightly job MAY fetch the public vendor specifications into the gitignored
  `specs-vendor/` directory for the contract drift check; it never commits them.
- Parsers, error mapping, redaction and local checks have property-based tests (seeded,
  reproducible generators) proving they never throw on arbitrary input, never reject a value the
  rule accepts, and never leak planted identity values.
- A consumer matrix installs the packed package into ESM and CommonJS projects on Node.js 24 and
  the latest Node.js, compiled with TypeScript 6.0, the latest 6.x and (non-blocking) 7.
- Every code example in the documentation compiles in CI against the public types.
- Live verification against the vendor TEST environment is an opt-in local script that prints
  shapes and counts only, never payloads.

Rationale: the vendor API has many undocumented edge cases; tests are the only durable record that
they are handled.

### VI. Versioning and Release

- Releases follow Semantic Versioning. A breaking change to any exported type, function, error
  kind or default behaviour requires a major version. While the version is `0.x`, a breaking
  change requires a minor version and a changelog entry marked as breaking.
- Every user-visible change carries a Changesets entry in the same pull request; the release
  generates `CHANGELOG.md` and the version bump from those entries.
- Error `kind` values are part of the public contract: adding one is minor, renaming or removing
  one is major.
- The package is published to npm under a scoped name, licensed Apache-2.0, and described as an
  unofficial SDK not affiliated with or endorsed by Stralfors.
- Publishing happens only from CI on a release tag, through npm trusted publishing (no long-lived
  publish token) with provenance; the publishing account has two-factor authentication.
  Prereleases go to the `next` dist-tag.
- Supported runtime: Node.js 24 or later, from ESM and CommonJS, declared in `engines`. Removing support for a Node
  major or deprecating an export is announced at least one minor release before it takes effect.

Rationale: consumers pin and upgrade the SDK on their own schedule, need to know what changed, and
need to trust that the package they install was built from this repository.

### VII. Drift Recorded as Generic Facts

- Differences between vendor documentation and observed API behaviour are recorded in the
  repository as generic facts: what the documentation says, what the API does, and how the SDK
  handles it.
- Drift records MUST NOT contain vendor correspondence, ticket numbers, contract details, the
  identity of any API client, or facts that only hold for one customer's setup.
- When observed behaviour changes, the record and the code are updated together.

Rationale: the drift log is the SDK's main value over the public docs, and it must stay
publishable.

## Security and Data Handling

- Credentials (client id, client secret, certificate, key, passphrase) are supplied by the
  consumer at runtime; the SDK never reads environment variables or files implicitly unless the
  consumer opts in, and never logs them.
- Personal data in requests (lookup candidates, recipient data, addresses) travels only in request
  bodies, never in URLs, query strings, log lines or error output. Exception: where the vendor API
  offers no body alternative, identifiers travel in the query and are covered by redaction canaries
  (never in log lines or error output).
- Requests that create documents are never retried automatically; a request whose outcome is
  unknown is reported as such, never assumed failed.
- Every request accepts an `AbortSignal`; cancellation never leaves a create request in an unknown
  state without saying so.

## Development Workflow and Quality Gates

- Work is spec-driven: specification, plan and tasks precede implementation for each feature.
- A pull request merges only when typecheck, lint, unit tests, type tests, the API report check,
  the package type-resolution check, the type coverage threshold, the package contents check,
  a Changesets entry for user-visible changes, property-based tests, the consumer matrix (required
  cells), compiled documentation examples, secret scan and the public-safety check (no vendor spec
  files, no denylisted strings) pass. The contract drift check runs nightly and opens an issue on
  a difference. The mutation threshold gates releases (Principle V).
- Each pull request states which principles it touches; reviewers verify compliance.
- A phase merges only with a GO audit, or an ATTENTION audit whose items the maintainer accepted
  in writing; implementation commits touching `test/**` and test commits touching `src/**` are
  rejected by a commit check.
- Complexity beyond the simplest working design is justified in the plan's complexity table.

## Governance

This constitution supersedes other practices in this repository. Amendments are made by pull
request that updates this file, states the reason, and bumps the version:

- MAJOR: a principle is removed or redefined in a backward-incompatible way.
- MINOR: a principle or section is added or materially expanded.
- PATCH: clarifications and wording that do not change meaning.

Compliance is checked in every review and before every release.

**Version**: 1.5.2 | **Ratified**: 2026-12-02 | **Last Amended**: 2026-12-07
