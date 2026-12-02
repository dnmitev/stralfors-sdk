# Research: Stralfors SDK Core

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-02

Each entry: decision, rationale, alternatives considered. All Technical Context unknowns are
resolved here.

## R1. HTTP client and mutual TLS

- **Decision**: `undici` `Agent` with `connect: { cert, key, passphrase, ca? }`, one agent per
  client, calls through `undici.request` with that dispatcher. Body size enforced while streaming
  (abort when the limit is passed), timeout via `AbortSignal.any([callerSignal,
  AbortSignal.timeout(ms)])`.
- **Rationale**: proven in the sibling public client; per-connection TLS options; keep-alive pool
  shared by token and API calls; abort support built in.
- **Alternatives**: global `fetch` (needs undici's `Agent` anyway for client certificates, and gives
  less control over body limits); `node:https` (no pooling control, callback API); a third-party
  HTTP client library (extra dependency, violates constitution II).

## R2. Rejected client certificate after TLS 1.3 handshake

- **Decision**: a connection reset (`ECONNRESET`, `UND_ERR_SOCKET`) is reported as `tls` until the
  client has received one successful response, and as `upstream` (retryable) afterwards. Real TLS
  and certificate error codes are always `tls`.
- **Rationale**: TLS 1.3 completes the client side of the handshake before the server checks the
  client certificate; the rejection arrives as a reset. Drift entry D-TLS-RESET.
- **Alternatives**: always `tls` (misreports keep-alive races); never `tls` (hides bad certificates).

## R3. Credential loading and validation

- **Decision**: `credentials: { clientId, clientSecret, cert, key, passphrase? }` where `cert` and
  `key` are `{ path: string } | string | Uint8Array` (string = PEM text). Read paths once with
  `fs.readFileSync` at client creation. Validate with `crypto.createPrivateKey({ key, passphrase })`,
  `new X509Certificate(cert)`, `x509.checkPrivateKey(privateKey)` and `x509.validTo`; any failure is
  `config`. Certificate replacement (FR-004): `client.setCredentials()` validates the new material,
  builds a new agent, swaps it atomically and closes the old one after in-flight calls finish.
- **Rationale**: matches how consumers store certificates (files) and secret managers (buffers);
  fails at startup instead of at the first request.
- **Alternatives**: PKCS#12 support (no consumer needs it yet; addable later without a breaking
  change); env loader (rejected in clarification).

## R4. Token source

- **Decision**: port the sibling design: HTTP Basic client credentials, form body
  `grant_type=client_credentials`, cache keyed per client, one shared in-flight fetch (detached from
  any single caller's abort signal), refresh margin `min(60 s, lifetime/2)`, evict only the token
  that received a 401. Claims parsed best-effort from the JWT payload; `scope` accepted as array or
  space-separated string; opaque tokens allowed. Token endpoint path `/v1/oidc/token` on the
  environment host. All token endpoint refusals map to `auth`.
- **Rationale**: SC-006 (one token request for 100 concurrent calls); FR-002/FR-003; observed token
  endpoint behaviour (drift D-TOKEN-*).
- **Alternatives**: per-call fetch (what hand-rolled consumers do; slow and hammers the endpoint).

## R5. Cancellation model

- **Decision**: every operation takes an options object `{ signal?, timeoutMs?, maxBodyBytes? }`.
  Shared work (token fetch) runs detached and each waiter races it against its own signal. Send
  records whether the request body was handed to the socket; abort before that is
  `cancelled`/`not_sent`, after it `cancelled`/`unknown`.
- **Rationale**: explicit parameters are the norm for libraries (no hidden async-local state);
  satisfies FR-026 and FR-009.
- **Alternatives**: async-local signal scope as in the sibling server (implicit, surprising in a
  library).

## R6. Dual ESM + CommonJS build

- **Decision**: `tsup` (esbuild) producing `dist/index.mjs`, `dist/index.cjs`, `dist/index.d.mts`,
  `dist/index.d.cts`; conditional `exports` with `import`/`require` each pointing at its own `types`.
  Sub-path export `./helpers` for the optional helpers. `sideEffects: false`.
- **Rationale**: one config, correct dual type declarations, verified by `@arethetypeswrong/cli`
  and `publint` (constitution II).
- **Alternatives**: `tsc` twice (extra scripts, `.d.cts` handling by hand); `tsdown` (newer, less
  proven); ESM-only (rejected by the user).

## R7. TypeScript version and type tooling

- **Decision**: build with TypeScript 6 (API Extractor, `type-coverage` and the tsup declaration
  build use its JavaScript API). Published declarations target consumers on TypeScript 6.0 and
  later: no syntax newer than 6.0 in `.d.ts`. A consumer matrix compiles against TypeScript 6.0,
  the latest 6.x and TypeScript 7; the 7 cell is non-blocking until the tooling supports it, then
  required. Type tests are `*.test-d.ts` run by `vitest --typecheck`.
- **Rationale**: user requirement (TypeScript 6+); TypeScript 7's native compiler does not yet
  serve every tool in constitution II, so it is checked but deferred as a gate.
- **Alternatives**: build with TypeScript 7 (breaks API Extractor or type coverage); support only
  the latest compiler (excludes consumers on 6.x).

## R8. Public types vs runtime schemas

- **Decision**: public types are hand-written interfaces in `src/types/`. Runtime zod schemas are
  annotated against them (`z.ZodType<PublicType>`) and type tests assert
  `expectTypeOf<z.infer<typeof schema>>().toEqualTypeOf<PublicType>()`. Schemas are lenient
  (`looseObject`, nullish where the API is inconsistent).
- **Rationale**: constitution I (hand-written types, nothing derived from vendor specs) and II
  (types equal runtime schemas).
- **Alternatives**: `z.infer` as the public type (types then live in schema code; API Extractor
  output becomes zod-shaped and noisy).

## R9. Error model across two builds

- **Decision**: one `StralforsError` class per build with `kind`, `status?`, `traceId?`,
  `operation`, `retryable`, kind-specific details, `outcome` on send errors. Brand with
  `Symbol.for('stralfors-sdk.error')`; exported `isStralforsError(e)` checks the brand, so it works
  across the ESM and CommonJS copies. Raw vendor payloads defined non-enumerable; `toJSON` and
  `util.inspect.custom` emit only safe fields.
- **Rationale**: constitution II/III; dual-package hazard.
- **Alternatives**: subclasses per kind with `instanceof` (breaks across builds); plain objects
  (lose stack traces).

## R10. Local checks and vendor regular expressions

- **Decision**: port the sibling rule-criterion parser and local check: prefix grammar for 27 known
  kinds plus `unknown`; skip patterns that are too long (> 500), .NET-only, divergent in JavaScript
  or at risk of catastrophic backtracking; run each match under a 20 ms budget with
  `vm.Script.runInContext({ timeout })`, capped at 500 timed matches per call.
- **Rationale**: FR-013/FR-014, constitution IV (never a false rejection).
- **Alternatives**: `re2` (native dependency, different semantics again); no pattern checks
  (loses the most useful hints).

## R11. Test infrastructure

- **Decision**: in-process `node:https` server with `requestCert: true`; throwaway PKI generated at
  test start with the `openssl` CLI into a temp directory (CA, server, good client with encrypted
  key, foreign client, self-signed server). Fixtures are synthetic. No vendor calls in CI.
- **Rationale**: Node has no certificate-issuing API; the sibling helper proves the approach;
  constitution I and V.
- **Alternatives**: committed test certificates (secret-scanner noise, expiry); `node-forge`
  (extra dev dependency).

## R12. Quality gates

- **Decision**: Vitest (unit + typecheck), `@vitest/coverage-v8`, Stryker with the Vitest runner on
  core logic (break threshold 80, nightly and pre-release), API Extractor report in `etc/`,
  `@arethetypeswrong/cli` and `publint` on the packed tarball, `type-coverage --strict --at-least
  99` plus 100 % on `src/index.ts` exports, `npm pack --dry-run` allowlist check, gitleaks secret
  scan, a denylist check for private identifiers, Changesets. Lint with oxlint.
- **Rationale**: constitution II, V, VI and quality gates.
- **Alternatives**: ESLint (slower, more config); semantic-release (less review control than
  Changesets).

## R13. Drift record

- **Decision**: `docs/drift.md`, one entry per difference with a stable id (`D-<AREA>-<NAME>`),
  fields: documented, observed, SDK handling, tests. Code and tests reference ids in comments and
  test names.
- **Rationale**: FR-040, constitution IV and VII.
- **Alternatives**: one file per entry (harder to scan); issues (not versioned with the code).

## R14. Letters

- **Decision**: share one Omni module parameterised by document type (`invoices` | `letters`);
  letter-specific request and response types; layouts instead of templates. Letter behaviour is
  assumed equal to invoices until the live check runs (drift entries marked "invoice-observed").
- **Rationale**: clarification answer A; the endpoints mirror each other.
- **Alternatives**: separate modules (duplicate transport and mapping code).

## R15. Health signal

- **Decision**: no separate health operation. `apiInfo()` (v2) is the health and lifecycle signal:
  reachable plus `status` (`active`, `deprecated`, `retired`, unknown kept). The v2 health paths are
  not routed by the gateway (plain-text 404, drift D-ROUTE-404) and the v1 health path belongs to
  the retired v1 API.
- **Rationale**: one working signal; v2 only (spec assumption).
- **Alternatives**: wrap the v1 health path (disappears with v1).

## R16. Logging and tracing

- **Decision**: no logging, no logging or telemetry dependency. `onEvent` hook with
  `{ operation, method, status?, durationMs, errorKind?, retried }`; a documented recipe forwards
  it to any logger. HTTP spans come from undici's `diagnostics_channel` events via the standard
  OpenTelemetry undici instrumentation; the SDK adds nothing for tracing.
- **Rationale**: a library must not choose the application's logger; payloads carry personal
  data; tracing already works through the HTTP layer.
- **Metrics**: the guide fixes `stralfors.client.request.duration` (histogram, ms) and
  `stralfors.client.request.errors` (counter) with attributes `operation`, `http.status`,
  `error.kind`, `retried`, and gives compiled recipes for an OpenTelemetry meter and for
  `prom-client`. Recipe dependencies are dev-only (docs compilation).
- **Alternatives**: bundled pino/console logger (dependency, leak risk); own OpenTelemetry spans
  and metrics in the core (dependency on the OpenTelemetry API); a separate optional
  `stralfors-sdk-otel` package (deferred until several consumers ask for automatic setup);
  publishing on a `diagnostics_channel` (useful for instrumentation packages; deferred, the hook
  covers current needs).

## R17. Documentation

- **Decision**: README; guides in `docs/guides/` (sending and idempotency, validation, Channel
  Lookup, Track & Trace, logging and tracing); API reference generated by TypeDoc from TSDoc;
  `CHANGELOG.md` (Changesets), `SECURITY.md`, `CONTRIBUTING.md`, `docs/drift.md`. Every fenced
  `ts` block in README and guides is extracted and compiled against the built declarations in CI
  (a small script; snippets may declare `declare const request: SendRequest<InvoiceDocument>` for
  context). TypeDoc runs with `treatWarningsAsErrors` and fails on undocumented exports.
- **Rationale**: FR-030, SC-011; docs that compile cannot drift from the API.
- **Alternatives**: hand-written reference (goes stale); doc site framework (more tooling than
  needed now; TypeDoc HTML can be published later with the release pipeline).

## R18. Additional test kinds

- **Decision**:
  - Consumer matrix: `test/consumers/{esm,cjs}` projects install the `npm pack` tarball; CI
    matrix over Node 24 / latest and TypeScript 6.0 / latest 6.x / 7 (7 non-blocking).
  - Property-based tests with `fast-check` (dev dependency) in `test/property/`: criterion parser
    and error mapping never throw; local check never throws, never rejects a value that matches
    its compiled pattern; planted ids never appear in error output.
  - Contract drift check: `scripts/contract-drift.ts` fetches the public vendor specs into
    `specs-vendor/` (gitignored), walks the operations in scope and compares their schemas with the
    field paths of the hand-written types in `src/types` (extracted with the TypeScript compiler
    API); reports added, removed or retyped fields; nightly job opens an issue with field
    paths only.
- **Rationale**: FR-041; catches consumer-facing breakage and vendor changes early.
- **Alternatives**: live nightly smoke against TEST (needs stored credentials; constitution V
  forbids vendor API calls in CI); snapshot tests of vendor specs (would commit proprietary
  content).

## R19. Attachments, digests and archiving

- **Decision**: the SDK never stores documents. It computes SHA-256 and decoded size for every
  `embeddedDocumentBinaryObject.value` in the serialised body (one pass, `node:crypto`), returns
  them on the send receipt and on every send error, passes them on send events, and the PDF
  helper returns the same digest for the bytes it encodes. An optional `maxRequestBytes` refuses
  oversized bodies locally. The sending guide shows archiving before send (object key from digest
  and consignment id) and matching receipts and Track & Trace results to the archive.
- **Rationale**: archiving needs storage credentials, a provider choice and a retention policy
  for personal documents, all owned by the application; the SDK's part is to make the archive and
  the send provably the same bytes. Base64 adds about a third to request size and the vendor limit
  is undocumented (open drift entry).
- **Alternatives**: built-in S3 upload (cloud dependency, credentials, GDPR retention decided by a
  library); a storage-adapter interface in the SDK (an abstraction with no second implementation
  yet; the receipt plus the guide covers it without one).
