# Implementation Plan: Stralfors SDK Core

**Branch**: `001-sdk-core` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-sdk-core/spec.md`

## Summary

A typed TypeScript client for API Omni v2 (invoices and letters), Channel Lookup and Track & Trace,
authenticated with OIDC client credentials over mutual TLS, plus optional helpers (rule-tree local
check, lookup and tracking mapping, polling, formatting). The design ports the proven parts of a
sibling public Apache-2.0 client (token cache, undici mTLS agent, error mapping with
non-enumerable fault payloads, rule criterion parser, local check with safe pattern handling,
lookup and tracking mappers) and reshapes them for a library: explicit `AbortSignal` per call, no
write guard, raw typed operations first, helpers in a separate entry point, hand-written public
types, dual ESM and CommonJS builds. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict) for the build; published declarations support
consumers on TypeScript 6.0 and later, TypeScript 7 checked non-blocking (R7); output targets
Node.js 24+.

**Primary Dependencies**: runtime `undici` (HTTP, mutual TLS) and `zod` (response and request
schemas). Dev: tsup, Vitest (+ typecheck, coverage-v8), Stryker (Vitest runner), API Extractor,
@arethetypeswrong/cli, publint, type-coverage, Changesets, oxlint, gitleaks, TypeDoc.
No logging or telemetry dependency (R16).

**Storage**: N/A (in-memory token cache and compiled-pattern cache only).

**Testing**: Vitest unit tests; integration tests against an in-process `node:https` server with
`requestCert` and an openssl-generated throwaway PKI (R11); `*.test-d.ts` type tests; property-based tests with seeded generators (a small standard-library PRNG, no extra dependency; a failure prints its seed and run index);
consumer matrix (ESM/CJS × Node 24/latest × TypeScript 6.0/6.x/7) against the packed tarball;
compiled documentation examples; contract drift check against fetched vendor specs (nightly);
Stryker on core logic nightly and pre-release (R18).

**Target Platform**: Node.js 24+ on Linux and macOS; browsers and edge runtimes unsupported
(FR-032).

**Project Type**: library (npm package, two entry points: root and `/helpers`).

**Performance Goals**: one token request per client lifetime window under any concurrency
(SC-006); abort settles within 100 ms (SC-005); SDK overhead negligible next to vendor latency
(0.3–1 s per call).

**Constraints**: default timeout 30 s, response limit 4 MB (FR-039); regex budget 20 ms per match,
500 timed matches per check (R10); no implicit environment access; no logging by default.

**Scale/Scope**: 3 API families, 2 Omni document types, about 20 operations, about 18 error kinds,
about 30 known criterion kinds.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Public-safe repository | No vendor specs committed; hand-written types (R8); synthetic fixtures; secret scan + denylist in CI; package allowlist | PASS |
| II. Strict TS, minimal runtime | strict; TypeScript 6 build, 6.0+ consumers, 7 non-blocking (R7); dual ESM/CJS with own declarations (R6); runtime deps undici + zod only, no logger (R16); type tests, API report, attw/publint, type coverage (R12); errors by `kind` / brand guard (R9) | PASS |
| III. Typed errors without identity leaks | stable kinds ([contracts/errors.md](./contracts/errors.md)); fixed messages; non-enumerable payloads; canary tests (SC-004) | PASS |
| IV. Hidden validations as client-side checks | automatic certain checks (FR-008); rule-tree helper never rejects on uncertainty (R10); each check cites a drift id (R13) | PASS |
| V. Test-first, mutation testing | TDD order in tasks; Stryker on core logic, threshold 80, nightly/pre-release; local mTLS server; property tests, consumer matrix, compiled docs, nightly contract drift check (R18); no vendor API calls in CI; opt-in live check | PASS |
| VI. Versioning and release | 0.x, Changesets, scoped Apache-2.0 package, `engines` >= 24; release pipeline is a later feature | PASS (pipeline deferred by design) |
| VII. Drift as generic facts | `docs/drift.md` with stable ids (R13); no vendor correspondence or customer facts | PASS |
| Security and data handling | credentials only from options; personal data only in bodies; send never retried; every call abortable | PASS |

Post-design re-check: PASS. No violations; Complexity Tracking left empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-sdk-core/
├── plan.md              # this file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── public-api.md    # public surface, endpoints, 401 replay table
│   └── errors.md        # error kinds, retryable, send outcome
├── audits/              # phase-NN.md audit verdicts (implementation workflow)
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
src/
├── index.ts                 # root entry: createClient, errors, constants, types
├── helpers.ts               # /helpers entry
├── client.ts                # createClient, options validation, setCredentials, close
├── config.ts                # ClientOptions, defaults, base URLs
├── credentials.ts           # path/PEM loading and validation (R3)
├── transport/
│   ├── agent.ts             # undici mTLS agent
│   ├── request.ts           # send one request: timeout, size limit, abort, events, 401 replay
│   └── token.ts             # token source, claims, scopes (R4)
├── errors/
│   ├── error.ts             # StralforsError, brand, isStralforsError, toJSON/inspect
│   └── map.ts               # HTTP response -> error kind, violations, fields
├── schemas/                 # zod schemas typed against src/types
├── types/                   # hand-written public types (omni, letters, lookup, tracking, rules)
├── constants.ts             # ENDPOINTS, channels, codes, statuses (FR-035, FR-037)
├── omni/
│   ├── documents.ts         # OmniDocumentApi for invoices | letters
│   └── checks.ts            # automatic request checks (FR-008)
├── lookup/
│   ├── api.ts               # start/read, extended start/read, pending state
│   └── checks.ts            # FR-018
├── tracking/api.ts          # search/history, query XOR check
└── helpers/
    ├── rules.ts             # criterion parser, hints, flatten
    ├── local-check.ts       # rule-tree check with pattern safety (R10)
    ├── lookup-map.ts        # mapLookup, mapExtendedLookup
    ├── wait.ts              # waitForLookup
    ├── tracking-map.ts      # outcomes, allow-list document
    └── format.ts            # formatTimestamp, digitsOnly, pdfAttachment

test/
├── helpers/                 # mtls PKI + server, fixtures (synthetic), canaries
├── unit/                    # one file per src module
├── integration/             # client against local mTLS server
├── property/                # seeded property tests: parsers, mapping, local check, redaction (FR-041b)
├── types/                   # *.test-d.ts
└── consumers/               # esm/ and cjs/ projects installing the packed tarball (FR-041a)

docs/
├── drift.md                 # FR-040, R13
├── adr/                     # NNNN-title.md decision records + README index (adr-writer)
├── diagrams/                # <name>.md Mermaid source, <name>.html + .archify.json views
└── guides/                  # sending, validation, lookup, tracking, logging-and-tracing (FR-030)

README.md  CHANGELOG.md  SECURITY.md  CONTRIBUTING.md

scripts/
├── live-check.ts            # opt-in TEST check (FR-033)
├── contract-drift.ts        # nightly vendor-spec comparison (FR-041c)
└── check-doc-examples.ts    # compiles every ts block in README and guides (SC-011)

etc/stralfors-sdk.api.md     # API Extractor report
```

**Structure Decision**: single library package. Core (client, transport, errors, schemas, typed
operations) under `src/` exported from the root entry; optional helpers under `src/helpers/`
exported from `/helpers`. Tests mirror `src/`, plus package-level smoke tests that import the
packed tarball from ESM and CommonJS.

## Delivery order (input for /speckit-tasks)

1. Tooling and gates: package.json, tsconfig, tsup dual build, Vitest, oxlint, API Extractor,
   attw/publint, type-coverage, pack allowlist, secret scan, denylist, Changesets, CI workflow.
2. Errors and error mapping, with identity canaries (P1 base for every story).
3. Credentials, agent, token source, request pipeline (Story 1).
4. Omni reads and API info; letters alongside invoices (Story 1).
5. Automatic checks, validate (Story 2); send with outcome (Story 3).
6. Rules parser and local check helper (Story 4).
7. Channel Lookup raw ops, pending state, mapping and wait helpers (Story 5).
8. Track & Trace raw ops and outcome helper (Story 6).
9. Cancellation across all operations (Story 7).
10. Consumer matrix, property-based tests, contract drift check, Stryker configuration.
11. Documentation: TSDoc on every export, TypeDoc reference, README, guides, compiled examples,
    SECURITY/CONTRIBUTING, drift record entries, live check script.

## Implementation workflow (input for /speckit-tasks and /speckit-implement)

Every phase of the delivery order is built by three separate agents with separate contexts. The
roles never merge: the agent that writes a test never writes the code that makes it pass.

| Role | Writes | Must not touch | Exit condition |
|---|---|---|---|
| **Test writer** | `test/**` (unit, integration, property, `*.test-d.ts`), fixtures, drift ids in test names | `src/**`, configs that relax gates | New tests fail for the right reason (red run recorded); every test names its FR/SC/scenario id; synthetic data only |
| **Implementer** | `src/**`, `docs/**` for the phase | any file under `test/**` (tests are read-only) | Phase tests pass (green run recorded); all gates of the phase pass; no test deleted, skipped or weakened |
| **Auditor** | `specs/001-sdk-core/audits/phase-NN.md` only (read-only on code) | everything else | Verdict written (see below) |
| **ADR writer** | `docs/adr/**`, `docs/diagrams/**` | `src/**`, `test/**`, gate configuration | Decisions of the phase recorded as ADRs; affected diagrams updated (Mermaid source, Archify view when available) |

**Per-phase sequence**

1. Test writer receives the phase's tasks, spec ids, contracts and data model; commits
   `test(phase-NN): …` with the red run output summarised (failing test names, failure reasons).
2. Implementer receives the same inputs plus the failing tests, never the test writer's reasoning;
   commits `feat(phase-NN): …` with the green run summarised. If a test looks wrong, the
   implementer stops and reports it; only the test writer changes tests, after the auditor or the
   user agrees.
3. Auditor receives the two commits, spec, constitution and gate output; writes the audit file.
4. On **GO** (or accepted **ATTENTION**) the ADR writer records the phase's decisions and updates
   the diagrams; commit `docs(adr): …`.
5. Next phase starts only after step 4.

**Audit checklist** (each item PASS / FAIL / N/A with evidence)

- Traceability: every FR, SC and acceptance scenario in the phase has at least one test; no test
  without a spec id.
- TDD evidence: the test commit precedes the implementation commit; the red run failed for the
  asserted behaviour, not for a missing import or typo.
- Role separation: the implementation commit changes no file under `test/**`; the test commit
  changes no file under `src/**`.
- Gates: lint, typecheck, unit, integration, type tests, property tests, API report, pack check,
  type coverage, docs compilation, safety scan (as applicable to the phase); mutation score on the
  phase's core logic modules when they changed (run on demand at audit time).
- Constitution: principles I–VII and Security (identity canaries, no vendor content, no new runtime
  dependency, drift ids cited, no logging).
- Test quality: assertions check behaviour, not implementation details; no snapshot of vendor
  payloads; edge cases from the spec covered; no flaky timing (fake timers for retries and waits).

**Verdict**: `GO` (all PASS), `ATTENTION` (only minor FAILs, each with a concrete fix and an owner
role), or `NO-GO` (any FAIL on TDD evidence, role separation, constitution or a required gate),
plus a confidence score 0–100 with the reason for any deduction.

**Enforcement**: role boundaries are checked twice: a pre-commit/CI script rejects a
`feat(phase-…)` commit that touches `test/**` and a `test(phase-…)` commit that touches `src/**`,
and the auditor verifies the diffs. Agent definitions live in `.claude/agents/` (test-writer,
implementer, phase-auditor, adr-writer). Their tool lists cannot limit Write or Edit to a path, so
role separation relies on the commit-role check (any `feat`, `fix` or `test` commit, with or
without a scope) and on the auditor, not on tool access.

**Initial ADRs**: before phase 1, the ADR writer turns the accepted decisions in
[research.md](./research.md) (R1–R19) and the constitution's structural choices into ADR 0001
onwards, and draws the architecture, send-sequence and phase-workflow diagrams as planned views.

**Token budget**: agents get a short structured brief (phase, task ids, spec ids, commits, files
to read) instead of conversation history, read only the files the ids need, and answer with a
fixed terse receipt (files, ids covered, red/green counts, gates, commit, blockers). The
implementer follows a laziness ladder (need → reuse → stdlib → undici/zod → one line → minimum
code) and marks deliberate shortcuts with `ponytail:` comments; the auditor flags
over-engineering. These rules are written into the agent files themselves, so they work without
any optional Claude Code plugin. Terse style applies to receipts only: code, tests, docs and
commit messages stay in normal clear English.

## Complexity Tracking

No constitution violations to justify.
