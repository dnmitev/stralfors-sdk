# Feature Specification: EDI Catalog Search

**Feature Branch**: `003-edi-catalog-search`

**Created**: 2026-12-07

**Status**: Draft (written by the plan step; run `/speckit-clarify` to challenge it)

**Input**: User description: "use Postman MCP and local resources to plan and extend the SDK with usage of EDI Catalog Search."

## Overview

Before an application sends an electronic invoice to a business recipient, it needs to know whether
the recipient can be reached and where to send the document: which address directory knows the
recipient (PEPPOL, NEA, NEMHANDEL, INFOLINK, TIEKE or KIVRA), the recipient's address and format,
and how the platform routes the message. The vendor's **EDI Catalog Search** API answers that with
two read-only calls: select a route for a company by organisation number, or for an electronic
address. Today integrators call it by hand, with the same mutual-TLS and token handling the SDK
already solves.

This feature adds EDI Catalog Search to the typed client as a fourth operation group next to
`omni`, `lookup` and `tracking`: typed queries, typed answers, local checks of the values the API
accepts, typed errors, cancellation, and a drift record of what the API does that its documentation
does not say. It follows the pattern set by feature 001 (typed client first, optional helpers on
top). Sending through the selected route is out of scope.

Primary user: an **application developer** deciding, per recipient, how to deliver an invoice.

## Clarifications

### Session 2026-12-07

- Q: Which operations are in scope? → A: The two documented read operations,
  `GET /rest/edi/v1/catalog/routeselector/companies` and `.../addresses` (vendor spec
  "EDI catalog search" 0.0.157, TEST and PROD, scope `catalogsearch.read`). No other catalog
  operation exists in the vendor spec.
- Q: Where does the organisation number or address travel? → A: In the query string; the vendor
  offers no body alternative. This is a justified deviation from the constitution's data-handling
  rule and is recorded in the plan's Complexity Tracking (the SDK keeps the values out of errors,
  events and inspect output).
- Q: What does "no route found" look like? → A: Observed (maintainer, PROD, 2026-12-07): HTTP 200
  where `preferredRoute` is null, `routes` is empty and an `error` field is null. The vendor spec
  declares neither the nulls nor an `error` field. The SDK maps it to an empty selection; what a non-null `error`
  carries is not yet observed (research R4).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Select a route for a company by organisation number (Priority: P1)

A developer has the recipient's organisation number and its identifier scheme code (an ISO 6523
code such as `0007`). They call one SDK method and get back the preferred route and all other
routes the catalog knows, or an explicit "none".

**Why this priority**: it is the main use of the API and the only one needed to decide how to send
an invoice to a company.

**Independent Test**: against a local test server that answers like the API, call
`catalog.routeForOrganization(...)` and check the request line and the typed answer; no vendor call.

**Acceptance Scenarios**:

1. **Given** a client with a token carrying `catalogsearch.read`, **When** the developer asks for a
   route with a code, an organisation number and `documentTypes` omitted, **Then** the request
   carries `documentTypes=INVOICE`, and the answer is the preferred route plus the route list.
2. **Given** `directories: ['PEPPOL', 'NEMHANDEL']`, **When** the call is made, **Then** the
   directories are sent as repeated parameters and the answer's route directories are typed values
   of the closed directory list (an unknown directory in an answer is kept as received).
3. **Given** `directoryOrder: ['PEPPOL', 'INFOLINK']`, **When** the call is made, **Then** the order
   is sent as one comma-separated value.
4. **Given** the API finds no route, **When** the call is made, **Then** the result says so
   (`routes` empty, no `preferredRoute`) and nothing is thrown.
5. **Given** a blank organisation number, a `code` that is not four digits, or a directory outside
   the closed list,
   **When** the call is made, **Then** it throws `request_invalid` naming the field, before any
   request is sent.

---

### User Story 2 - Select a route for an electronic address (Priority: P1)

Same as Story 1 for a recipient known by electronic address (for example a PEPPOL participant
address) instead of an organisation number.

**Why this priority**: the same decision, the other input; both operations ship together because
they share every type and check.

**Independent Test**: as Story 1, against `.../addresses`.

**Acceptance Scenarios**:

1. **Given** a code and an address, **When** the call is made, **Then** the request goes to the
   addresses operation and the answer has the same shape as Story 1.
2. **Given** `directoryOrder` containing `TIEKE`, **When** the call is made, **Then** the SDK sends
   it without a local rejection (the addresses operation documents `TIEKE` in the order list; the
   companies operation does not, and whether the API accepts it there is the open probe T005, see
   research R5).

---

### User Story 3 - Errors, cancellation and privacy behave like the rest of the SDK (Priority: P2)

A developer or operator sees the same typed errors, `AbortSignal` support and event hook as for the
other operation groups, and the recipient's organisation number or address never shows up in an
error, an event or a log-style rendering.

**Why this priority**: required by the constitution (Principle III); without it the feature cannot
merge, but it adds no new capability for the developer.

**Independent Test**: error-kind table tests and identity canaries over the two operations.

**Acceptance Scenarios**:

1. **Given** a token without the scope, **When** the call is made, **Then** the error is
   `forbidden` (HTTP 403) or `auth` (HTTP 401) with the status kept.
2. **Given** a planted organisation number and address, **When** any catalog error is spread,
   JSON-stringified or inspected, **Then** neither value appears.
3. **Given** an `AbortSignal` aborted mid-call, **Then** the call rejects with `cancelled`.
4. **Given** the `onEvent` hook, **Then** the call's event has the operation name and status but no
   path, query or value.
5. **Given** the API answers 400 with a `compositeFault` body, **Then** the error is `bad_request`
   (not `validation_failed`), the status is kept, the vendor text is not in any enumerable
   property, and a message containing `ICD code not valid` yields `fields: ['code']`.

---

### User Story 4 - Know whether a company is reachable, as a helper (Priority: P3)

A developer who only needs a yes/no, plus the directory and format, calls an optional helper in the
`/helpers` entry point that reduces a selection to "reachable" or "not reachable" and names the
preferred directory. The helper never replaces the raw call.

**Why this priority**: convenience; the typed client already carries all the information.

**Independent Test**: pure function tests on synthetic selections.

**Acceptance Scenarios**:

1. **Given** a selection with a preferred route, **Then** the helper says reachable and returns
   directory, format and, when present, the Infolink address and message type.
2. **Given** an empty selection, **Then** the helper says not reachable.

### Edge Cases

- `directories` empty array: the parameter is omitted (the API searches all directories).
- `directoryOrder` limits the search to the listed directories; the SDK does not cross-check it
  against `directories` (the API's rule is not documented; no local check, Principle IV).
- A route with a directory the SDK does not know: kept as received, never an error.
- Several routes: the preferred route is repeated inside `routes` or not; the SDK does not assume
  either (research R4).
- The token lacks the catalog scope: surfaces as `forbidden`; `client.scopes()` already reports the
  scopes so a developer can check up front.
- `sender` and `tenantId` are optional pass-through values; their format is not validated.
- A `code` that is not four digits is refused locally (`request_invalid`, field `code`): the API
  refused every such value tried. A four-digit code the API's ICD list does not know is a server
  400 (`bad_request`, `fields: ['code']`); the SDK cannot know the list (R4b, R13).
- A placeholder organisation number with a valid `code` is not an error: it answers an empty
  selection.
- Response bodies the API double-encodes as a JSON string are unwrapped by the transport already
  (D-OMNI-DOUBLE-ENCODED).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-044**: The client MUST expose `catalog.routeForOrganization(query, opts?)` and
  `catalog.routeForAddress(query, opts?)`, both read-only `GET` calls, both repeatable once after a
  401 with a fresh token (like every GET).
- **FR-045**: A query MUST carry `code` (identifier scheme code) and exactly one of
  `organizationNumber` or `address`; `documentTypes` defaults to `['INVOICE']`; `directories`,
  `directoryOrder`, `sender` and `tenantId` are optional. `directories` is sent as repeated
  parameters, `directoryOrder` as one comma-separated parameter.
- **FR-046**: The SDK MUST export the closed value lists as constants and types:
  `CATALOG_DIRECTORIES` (`PEPPOL`, `NEA`, `NEMHANDEL`, `INFOLINK`, `TIEKE`, `KIVRA`) and
  `CATALOG_DOCUMENT_TYPES` (`INVOICE`), in line with FR-037. Each directory and each known scheme
  code has an explanation (`CATALOG_DIRECTORY_INFO`, `CATALOG_SCHEME_CODE_INFO`) stating only
  documented or verified facts; `CATALOG_SCHEME_CODES` lists only codes proven accepted by the API
  and the `code` query type stays open to other four-digit values (research R13).
- **FR-047**: Before sending, the SDK MUST throw `request_invalid` naming the field for: a blank or
  non-string `organizationNumber` or `address`; a `code` that is not exactly four digits (never
  trimmed); both or neither of the two identifiers; a
  `directories` or `directoryOrder` entry outside the closed list; a `documentTypes` entry outside
  the closed list. Field names only, never values.
- **FR-048**: The answer MUST be typed as `RouteSelection` (`preferredRoute?`, `routes`), each route
  with `directory`, `address`, `format`, `code` and optional `infolink {address, messageType}`;
  unknown fields are kept; an answer with no routes is a normal result, not an error.
- **FR-049**: A 200 answer with no routes (`preferredRoute: null`, `routes: []`, as observed) MUST
  resolve to an empty selection, not an error; a non-JSON 404 MUST stay `route_not_found`; 400
  stays a 400 `bad_request` for catalog operations (never `validation_failed`: the API's catalog
  faults carry no document violations, R4b); 401, 403, 429, 5xx map as for every other operation. A non-null `error`
  field in an answer is kept as received and does not by itself make the call throw until its
  meaning is observed. No new error kind is added.
- **FR-050**: The organisation number, address, `sender` and `tenantId` MUST NOT appear in error
  messages, enumerable properties, `JSON.stringify` or `util.inspect` output, nor in the per-call
  event (Principle III, FR-020 pattern).
- **FR-051**: The optional helper `routeReachability` in `@dnmitev/stralfors-sdk/helpers` MUST reduce
  a selection to reachable or not reachable with the preferred route's directory, format and
  Infolink details; it MUST NOT call the API.
- **FR-052**: Differences between the vendor documentation and observed behaviour MUST be recorded
  in `docs/drift.md` as generic facts with ids `D-CATALOG-*` before the story that depends on them
  merges; the contract drift check MUST cover the catalog response schema; a `docs/guides/catalog.md`
  guide with compiled examples MUST be added, and the live check MUST gain a catalog probe that
  prints shapes and counts only.

### Key Entities

See [data-model.md](data-model.md): `CatalogQueryBase`, `CatalogOrganizationQuery`,
`CatalogAddressQuery`, `CatalogDirectory`, `CatalogSchemeCode`, `CatalogDocumentType`,
`RouteSelection`, `CatalogRoute`, `InfolinkRoute`, `Reachability`, and the value-list constants
(`CATALOG_DIRECTORIES`, `CATALOG_DIRECTORY_INFO`, `CATALOG_SCHEME_CODES`,
`CATALOG_SCHEME_CODE_INFO`, `CATALOG_DOCUMENT_TYPES`).

## Success Criteria *(mandatory)*

- **SC-012**: A developer gets a route selection for a company with one call and no more than six
  lines of code (compiled documentation example).
- **SC-013**: Every FR-047 violation is rejected locally with zero requests sent (counted by the
  local test server).
- **SC-014**: The identity canaries find no planted organisation number, address, sender or tenant
  value in any catalog error kind (all rendering paths).
- **SC-015**: No new runtime dependency and no new error kind; API report changes are additive only
  (minor release).
- **SC-016**: The contract drift check reports no unexplained difference between the vendor
  catalog response schema and `RouteSelection`.

## Assumptions

- The first consumer calls the TEST and PROD hosts with an API client that has the
  `catalogsearch.read` scope; scopes are the vendor's to grant (D-TOKEN-GRANT-IGNORED).
- Only `INVOICE` is a document type today; the list is closed per the vendor spec and is extended
  when the spec adds values.
- The catalog has no agreement concept: no `actionId` is involved, so `agreement_not_found` never
  comes from these operations.
- Only the companies operation has been observed live. The addresses operation is assumed to
  answer in the same shapes (empty selection, `compositeFault` 400) until the maintainer's probe
  (tasks T004) confirms it; a difference changes FR-048 and FR-049 before implementation.
- Observed behaviour of the live API (empty answers, error bodies, directory-order handling) is
  confirmed by the maintainer through the opt-in live check and recorded as drift entries; CI never
  calls the vendor.
