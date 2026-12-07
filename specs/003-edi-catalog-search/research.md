# Research: EDI Catalog Search

Sources used: the vendor OpenAPI document "EDI catalog search" 0.0.157 (public developer portal,
TEST and PROD identical apart from host; read locally, not committed), the maintainer's Postman
collection (folder *EDI Catalog Search*: two generated probe requests with placeholder data and
spec-driven contract assertions, no hand-written catalog tests, no recorded real answers), the
existing SDK code (transport, error mapping, lookup, tracking) and its ADRs. No catalog behaviour
has been observed live yet; items that need it are marked **live** and scheduled as phase C0.

## R1. Where the operations live

- **Decision**: `client.catalog.routeForOrganization(query)` and `client.catalog.routeForAddress(query)`.
- **Rationale**: one operation group per vendor API family (`omni`, `lookup`, `tracking`); the
  method names say what the caller has (organisation or address), not the vendor's
  `selectRouteFrom*` operation ids.
- **Alternatives**: one method with a discriminated union (hides two distinct endpoints, weaker
  typing of the identifier); names copied from the operation ids (leaks vendor naming).

## R2. Request building

- **Decision**: reuse the transport `request` and the `withQuery` helper; extend `withQuery` so an
  array value is appended once per item (`directories=PEPPOL&directories=NEMHANDEL`, the form the
  spec and the Postman requests use). `directoryOrder` is joined with commas by the caller.
  `documentTypes` defaults to `['INVOICE']` and is sent as repeated parameters too.
- **Rationale**: the helper is 6 lines today and already shared by omni and tracking; no new
  query library.
- **Alternatives**: a catalog-local query builder (duplicates `withQuery`); changing all callers to
  an options object (churn without need).
- **Observed (maintainer, 2026-12-07)**: a request with `directoryOrder=PEPPOL%2CINFOLINK`
  (comma percent-encoded, as `URLSearchParams` writes it), repeated `directories` parameters and
  `documentTypes=INVOICE` is accepted by the PROD host. So no hand-built parameter is needed. Not
  yet recorded: the status and body shape of that answer (the sample used the spec's placeholder
  organisation number), so it does not settle R4. The sample was exported from Postman: the
  bearer header is set by the collection's pre-request script (OAuth2 client credentials, HTTP
  Basic to the token URL, token cached until 60 s before expiry) and is not part of the exported
  snippet; the `Cookie` is Postman's cookie jar. The SDK does the same token exchange (D-TOKEN-BASIC)
  and needs and records no cookie.

## R3. Identifiers in the URL

- **Decision**: accept the query string as the only carrier, keep the values out of every output
  the SDK controls, and record the deviation in Complexity Tracking with a proposed constitution
  PATCH.
- **Rationale**: the API offers no alternative. The transport already keeps path and query out of
  the per-call event (`onEvent` carries operation, status, timings only) and error messages are
  fixed templates; the canary tests extend to the new operations to prove it.
- **Alternatives**: refuse the feature (loses the use case); put values in a header (not read by
  the API).

## R4. "No route found"

- **Observed (maintainer, PROD, 2026-12-07)**: a query that matches nothing answers **HTTP 200**
  in which `preferredRoute` is null, `routes` is empty and `error` is null. Two differences from the vendor
  spec: nulls where the spec shows optional fields, and an `error` field the spec does not
  declare (drift `D-CATALOG-NO-MATCH-200` and `D-CATALOG-ERROR-FIELD`). No answer with routes has
  been seen (the maintainer has no known-matching sample), so the shape of a found route is
  taken from the spec only.
- **Decision**: a no-match is a normal result, not an error. The schema accepts `null` for
  `preferredRoute` and turns it into an absent property, defaults `routes` to `[]`, and keeps
  `error` as received. No `fallback` hook is needed: there is no non-2xx no-match to catch, so the
  earlier "JSON 404 means empty" idea is dropped. Non-JSON 404 stays
  `route_not_found`. A JSON 404 would map to `agreement_not_found` today, which is wrong for an
  API without agreements; it has not been seen, so C0 checks for it and adds a catalog-specific
  mapping only if it occurs. ADR 0046 records the decision.
- **Rationale**: whether a company is reachable is the question; "no" is an answer, as ADR 0035
  decided for pending lookups. The real answer makes this simpler than the spec-only design.
- **Alternatives**: throw on empty routes (turns the main negative path into an error); a new
  error kind (not needed); `null` result (loses the typed shape).
- **Open (no sample available, maintainer 2026-12-07)**: what a non-null `error` holds (string or object?) and whether it comes with
  HTTP 200 or a 4xx. Until seen, the SDK exposes it as `error?: unknown` and treats a selection
  whose `error` is non-null as a result, not a throw, because guessing a throw rule could reject
  an answer the API means as success (Principle IV). Probes to run: malformed `code`, unknown
  directory name, missing scope. A found route needs a company known to be in a directory; the
  maintainer has none, so found-route handling and the `error` field rest on the spec and
  synthetic fixtures, are marked unverified in the guide and drift record, and are revisited when
  a real sample turns up (a consumer's first live match is the natural moment). This does not
  block the feature: both fields are kept as received, so a surprise cannot cause a false reject.

## R4b. Observed 400 answers (maintainer, PROD, 2026-12-07; HTTP status assumed 400 from `faultCode`)

All three share one body shape: a `compositeFault` object whose `faults` list holds one entry with
an explanation text and a fault code, plus a top-level `message` string. No `errors` map, no
`paramValues`, no `traceId`.

| Probe (values synthetic) | `message` | Reading |
|---|---|---|
| `code` of 8 digits | a message ending in the phrase `ICD code not valid` | the API checks `code` against a list of ICD codes; no value is echoed |
| `directoryOrder` with an unknown name | a generic invalid-parameters message | the order is checked against the closed directory list |
| required `organizationNumber` missing | the same generic invalid-parameters message | required parameter, generic text, field not named |

Also observed: with a valid `code` (`0007`) a placeholder organisation number is **not** rejected
and answers a no-match (R4), so the API checks no organisation-number format for that scheme.

**Addresses operation (maintainer probe, PROD, 2026-12-07, placeholder values; T004)**: the same
shapes as companies, so FR-048, FR-049 and `RouteSelection` stand unchanged.

| Probe (values synthetic) | Status | Reading |
|---|---|---|
| valid `code`, placeholder address | 200 | no-match: `preferredRoute` null, `routes` empty, `error` null (as companies, `D-CATALOG-NO-MATCH-200`) |
| `code` of 8 digits | 400 | `compositeFault` shape; message `Invalid address format error: ICD code not valid` (contains the phrase, so the `/ICD code not valid/i` match holds; the prefix differs from companies) |
| `directories=NOPE` | 400 | generic invalid-parameters message, same as companies |

Also observed on TEST with an API user lacking the catalog scope: valid-parameter calls answer 403
`Access Denied` (same `compositeFault` shape, maps to `forbidden`), while an unknown `directories`
value answers 400 before the access check; an invalid `code` answers 403, so `code` is validated
after authorisation.

- **Decision (error mapping)**: today's mapper turns any 400 with `compositeFault.faults` into
  `validation_failed` (documents, with `paramValues` violations). These catalog faults carry no
  `paramValues` and there is no document, so that kind would mislead. Catalog operations map a 400
  to `bad_request` instead (operation-scoped in `mapHttpError`, so Omni behaviour and the public
  contract of existing kinds do not change). `faultCode` stays in the non-enumerable raw body; the
  vendor `message` is dropped from enumerable output (fixed templates, Principle III). When the
  message is exactly "ICD code not valid" (any case), `fields` is `['code']`, a fixed name
  derived from a fixed phrase. Audit question: whether to generalise to "faults without
  `paramValues` are `bad_request`" for all operations (a behaviour change, a major under 0.x
  rules only if a consumer branches on it).
- **Decision (local checks)**: `directoryOrder` entries outside the six names are certain rejects
  (observed), so the local check stays. `directories` entries are certain rejects too (an unknown
  name answered 400, same session). `code`: three more probes (4 letters, 5 digits, 8 digits) all
  answered "ICD code not valid", while `0007` is accepted. An ISO 6523 ICD is exactly four digits,
  so a value that is not four digits can never be valid whatever list the API holds. Local check:
  `code` must match `^\d{4}$` on the exact string (never trimmed), cited to `D-CATALOG-ICD-CODE`,
  with a passing and a failing example and a property test that no four-digit value is rejected.
  Whether a four-digit value is a *known* ICD stays with the server (R13). No
  organisation-number or address format check.
- **Alternatives**: map to `validation_failed` (wrong semantics); a new `catalog_invalid` kind
  (contract growth); parse the message into more fields (fragile, only one phrase is known).

## R5. Documentation inconsistencies seen in the spec (drift candidates)

- `directoryOrder` valid values read `PEPPOL,NEMHANDEL,NEA,INFOLINK,KIVRA` on the companies
  operation (no `TIEKE`) and `...,INFOLINK,TIEKE,KIVRA` on the addresses operation, while the
  `directories` enum lists all six for both. **Observed (maintainer probe, PROD, 2026-12-07, T005): `TIEKE` in `directoryOrder` on the companies operation is accepted (200, no match), so `D-CATALOG-ORDER-VALUES` is not needed.** Candidate `D-CATALOG-ORDER-VALUES` (dropped): **live** check
  whether `TIEKE` in the order is accepted on companies. Until observed the SDK accepts all six
  everywhere (no local rejection it is not certain of, Principle IV).
- `directoryOrder` "will only search these directories", so it also filters. No local cross-check
  with `directories` (rule undocumented). Candidate `D-CATALOG-ORDER-FILTERS`, **live**.
- The directory named `INFOLINK` is the vendor's internal directory; its routes carry an `infolink`
  object. Documented, no drift.
- The `code` parameter is "an ISO 6523 value" with no pattern; Postman samples show `0007` and
  `0088`. Checked non-blank only. A pattern becomes a local check only if the API proves one
  (Principle IV).
- The response schemas declare no required fields. The SDK schema is lenient: everything
  optional, unknown fields kept, `routes` defaulted to `[]` (as `D-TT-NULL-DOCUMENTS`).
- Candidate entries from R4/R4b: `D-CATALOG-NO-MATCH-200`, `D-CATALOG-ERROR-FIELD`,
  `D-CATALOG-ERROR-SHAPE` (compositeFault without `paramValues`), `D-CATALOG-ICD-CODE`,
  `D-CATALOG-ORDER-INVALID`, `D-CATALOG-DIRECTORIES-INVALID` (unknown directory refused),
  `D-CATALOG-TENANT-OPTIONAL` (`tenantId` not needed for `KIVRA` searches seen so far).
- The spec describes the companies and addresses answers with the same `SelectedRoute` type. The
  vendor's other catalog schemas (`Company`, `Agreement`, `ElectronicAddress`, ...) are not used by
  any documented operation, so they are not modelled (YAGNI).

## R13. Value lists with explanations (SDK ergonomics)

The directory names and scheme codes behave like hard-coded server lists, so the SDK ships them as
documented constants, in the style of `INVOICE_TYPE_CODE_INFO` (FR-035, FR-037).

- **Directories**: `CATALOG_DIRECTORIES` plus `CATALOG_DIRECTORY_INFO` (`name`, `description`,
  `country?`). Only what the vendor documents or is public knowledge is stated:
  `INFOLINK` is the vendor's internal address directory (documented); `PEPPOL` is the pan-European
  network; `NEMHANDEL` the Danish, `TIEKE` the Finnish and `KIVRA` the Swedish digital mailbox
  infrastructure. `NEA` has no vendor explanation; its description says so rather than guess.
  The `KIVRA` entry notes the documented `tenantId` parameter ("the sender's Kivra tenantId");
  the probe below found it is not required.
- **Scheme codes**: `CATALOG_SCHEME_CODES` plus `CATALOG_SCHEME_CODE_INFO` (`name`, `description`)
  listing only codes **proven accepted** by the API; the query type is open
  (`CatalogSchemeCode | (string & {})`), so other four-digit codes still type-check and
  autocomplete is kept. **Observed accepted (maintainer, PROD, 2026-12-07)**: `0007`, `0088`,
  `0192`, `0184`, `0037`, `0213`, `0060`, `9908`, `9925` (each answered 200, empty selection, with a placeholder organisation
  number). Their descriptions come from the public ICD register (to be checked in review):
  `0007` Swedish organisation number, `0088` GLN, `0192` Norwegian organisation number
  (Enhetsregisteret), `0184` Danish CVR number, `0037` Finnish business id (LY-tunnus), `0213` Finnish VAT number, `0060` DUNS, `9908`
  (description unconfirmed, a Peppol 99xx scheme code), `9925` Belgian VAT number (the last four descriptions are the least
  certain; the tasks verify each against the public register before they ship, and a code whose
  meaning cannot be confirmed gets the neutral description "Scheme code accepted by the API"). All
  nine probed codes were accepted, so the open list is now nine long and still grows by probe.
- **Observed (same session)**: `directories=KIVRA` with `directoryOrder=KIVRA` and **no**
  `tenantId` and no `sender` is accepted (200, empty selection), so `tenantId` is not required for
  KIVRA, at least at that level (a found Kivra route might still need it; unknown). The
  `KIVRA` info entry therefore carries no `requires`. `directories=NOPE` answers 400 "One or more
  request parameters are invalid.", so `directories` is a closed list like `directoryOrder`.
- **Probe plan (phase C0, no values needed)**: a valid ICD with a placeholder organisation number
  answers 200 (no match) and an unknown one answers 400, so the accepted set can be read off
  without any real company. Candidates from the public ICD/PEPPOL scheme registry to probe, one
  call each: `0088`, `0192`, `0184`, `0037`, `0213`, `0060`, `9908`, `9925`. Also probe
  `directories=KIVRA` without `tenantId`, one directory at a time for `directories` validation
  (done: refused), and `sender` left out (done: optional). The live check
  gets a `--catalog-probe-codes` mode that prints accepted and refused codes only.
- **Rationale**: the user asked for enums with explanations; a closed type would break on a code
  the API accepts but the SDK has not met, and an unverified list would claim support it cannot
  back (Principle IV). Proven-accepted lists grow with each probe.
- **Alternatives**: a full ISO 6523 table (unverified against this API, long); free strings only
  (no help for the developer); a strict union type (breaks on new codes).

## R6. Types of the answer

- **Decision**: `RouteSelection { preferredRoute?: CatalogRoute; routes: CatalogRoute[] }`;
  `CatalogRoute { directory, address, format, code, infolink?, [key: string]: unknown }` where
  `directory` is `CatalogDirectory | (string & {})` so unknown values type-check but still
  autocomplete. Derived from the zod schema; an equality type test ties them together (FR-048).
- **Rationale**: same lenient approach as lookup and tracking; the vendor adds enum values over
  time (0.0.157 shows the spec moves).
- **Alternatives**: strict enum (breaks on a new directory); modelling `Company`/`Agreement`
  (unused schemas).

## R7. Authorisation

- **Decision**: no SDK logic; a missing scope is the existing `forbidden` (or `auth`). The guide
  shows `client.scopes()` for an up-front check of `catalogsearch.read`.
- **Rationale**: the token always carries whatever the vendor configured (D-TOKEN-GRANT-IGNORED);
  nothing the SDK can request or repair.

## R8. Helper

- **Decision**: `routeReachability(selection)` in `/helpers` returns
  `{ reachable: false } | { reachable: true, directory, format, address, infolink? }` from the
  preferred route (falling back to the first route when only `routes` is filled). Pure function.
- **Rationale**: matches the `lookup-map` and `tracking-map` helpers; zero I/O.
- **Alternatives**: a `canReach(client, ...)` convenience that calls the API (hides the raw call,
  breaks the typed-client-first layering).
- **Open choice (decided)**: when `preferredRoute` is absent but `routes` is not empty, the first
  route is used and `source: 'first-route'` is returned so callers can see it was not the vendor's
  preference. Revisit if the live answers show that never happens.

## R9. Contract drift and live probe

- **Decision**: add pair `catalog.route` (`edi_catalog_search`, `SelectedRoute`, `RouteSelection`)
  to `scripts/contract-drift.ts`; add an opt-in catalog probe to `scripts/live-check.ts` that takes
  the code and identifier from arguments or environment (never committed) and prints status,
  route count, directory names found and error kinds only.
- **Rationale**: the nightly check is the existing way to catch vendor schema changes; the live
  check is the existing way to observe behaviour (ADR 0045, live check stays local, no credentials
  in Git or CI).
- **Alternatives**: copying the Postman collection into the repo (contains workspace-specific
  scripts and placeholder data; vendor-derived), a CI live call (forbidden by Principle V).

## R10. Postman

- **Decision**: the SDK repository gets no Postman artifacts. After phase C0, the maintainer
  should add hand-written catalog tests (found / none / 4xx shapes) to the maintainer's own
  collection, next to the hand-written Channel Lookup tests; this plan changed nothing in Postman.
- **Rationale**: the collection is a private tool carrying the maintainer's workspace conventions;
  the SDK's evidence is its own drift entries and tests.

## R11. Release and records

- **Decision**: Changesets minor entry (`0.3.0`); ADR 0046 (no-match as empty selection; query
  carriage of identifiers); `D-CATALOG-*` drift entries; guide `docs/guides/catalog.md`; demo deck
  refresh via the `update-demo-slides` skill after merge; README operation table updated.
- **Rationale**: Principles VI and VII, and the repository's existing practice.

## R12. Working in parallel sessions

- **Decision**: this feature is developed in the git worktree
  `.claude/worktrees/003-edi-catalog-search` on branch `worktree-003-edi-catalog-search`; the other
  sessions keep the main checkout. `.specify/feature.json` is not tracked, so each session that
  runs a speckit script sets `SPECIFY_FEATURE_DIRECTORY=specs/003-edi-catalog-search`.
- **Rationale**: no shared working tree, no shared index; role-separated commits (test-writer,
  implementer) stay on one branch without clashing with other sessions' changes. Branch name:
  rename with `git branch -m 003-edi-catalog-search` before the first push if the shorter name
  is wanted (the commit-role check does not depend on it).
- **Caution**: the git stash stack is shared across worktrees; use WIP commits, not bare
  `git stash`.

All NEEDS CLARIFICATION items are resolved by a decision above; the **live** notes are
observations that fix a predicate or a drift entry, not open design questions.
