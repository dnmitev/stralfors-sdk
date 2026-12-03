# Feature Specification: Stralfors SDK Core

**Feature Branch**: `001-sdk-core`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "TypeScript SDK core for the Stralfors APIs: OIDC client-credentials authentication over mutual TLS for TEST and PROD environments; API Omni invoice operations (send, validate dry run, channels, templates, rules, example document, API info/health); rule tree parsing and offline local validation of a document against rule trees; Channel Lookup (plain lookup and extended lookup, start and read result); Track & Trace (document search by invoice number / external document id / document id, document history, per-channel outcome mapping); typed errors with stable kinds that keep vendor fault details but never leak identity data; cancellation of every call via AbortSignal. Edge cases from known undocumented API behaviour, written as generic facts."

## Overview

Integrators that send invoices and letters through the Stralfors output-management platform today
rebuild the same client from scratch: mutual-TLS token handling, an error format that changes
shape per status code, validation rules the published documentation does not mention, and three
separate APIs (API Omni, Channel Lookup, Track & Trace) with different vocabularies. This feature
delivers one library that an application developer installs to do all of that correctly, with the
undocumented behaviour already handled.

The library has two layers. The **typed client** is the core: once created with credentials, it
calls each endpoint with typed requests and typed responses, handling authentication, errors and
cancellation. The **helpers** (local validation, lookup result mapping, tracking outcomes, polling)
are optional and built on top of the typed client; they never replace a raw typed call.

The primary user is an **application developer** integrating a back-office system (the first
consumer is an internal invoicing application). Secondary users are **operators** who read the
SDK's errors in logs and support tickets.

## Clarifications

### Session 2026-12-02

- Q: How does reading a lookup result report "not ready yet"? → A: The plain lookup answers 404
  and the extended lookup answers 400 "invalid lookup" while a result is not ready (both also for
  an unknown id). The SDK returns a `pending` state, not an error, and the wait helper polls by
  default up to 10 times, 1 second apart (observed API behaviour).
- Q: How does the token endpoint behave on bad input? → A: The client id and secret are sent with
  HTTP Basic authentication; the grant type is ignored (a token is issued even for an unsupported
  or missing grant type); an unknown client answers 403 and missing credentials 400. All token
  endpoint refusals map to `auth` (observed API behaviour).
- Q: How should `send` report its outcome? → A: `send` resolves to an accepted receipt and
  throws typed errors for everything else; every error from `send` carries `outcome: 'not_sent'`
  (raised before the request left) or `outcome: 'unknown'` (raised after it left: timeout, reset,
  abort, 5xx). A refused send (400, 409, 401, 403, 404) is a typed error with `outcome: 'not_sent'`
  because the server processed and rejected it.
- Q: Which Stralfors APIs does feature 001 cover? → A: API Omni v2 invoices and letters, Channel
  Lookup and Track & Trace, each as a typed client plus the optional helpers. Other API families
  (SMS, parcel notification, payment service, EDI services and others) come in later features
  following the same pattern.
- Q: Should raw validate and send refuse documents that break a rule the SDK is certain about? →
  A: Yes. They run a small built-in set of certain, channel-independent checks (agreement id,
  consignment id, document parts, header timestamp format, date formats) and throw
  `request_invalid`; channel-dependent checks come from the opt-in rule-tree helper.
- Q: Which operations may be repeated once with a fresh token after a 401? → A: Every GET,
  validate and the lookup starts; never send (a 401 on send surfaces as `auth` with
  `outcome: 'not_sent'`).
- Q: How are credentials supplied? → A: Client id, secret and optional passphrase as values;
  certificate and key either as file paths (read at client creation) or as in-memory PEM text or
  bytes. The SDK validates the material at creation (`config` error on failure) and never reads
  environment variables.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Authenticate and read API Omni metadata (Priority: P1)

A developer supplies a client id, client secret, client certificate and private key for one
environment (TEST or PROD). The SDK obtains an access token over mutual TLS, reuses it until
shortly before expiry, and lets the developer read API status, health, the channels available to
the client or to one agreement, the layout templates, and the example document.

**Why this priority**: Every other capability depends on a working authenticated connection. Read
calls are safe in both environments, so this slice proves credentials and connectivity without
side effects.

**Independent Test**: Against a local mutual-TLS test server, create a client with synthetic
credentials, call the channel list with and without an agreement id, and confirm one token request
serves many calls, an expired token is renewed, and a rejected certificate produces a TLS error.

**Acceptance Scenarios**:

1. **Given** valid credentials for TEST, **When** the developer lists channels twice, **Then** the
   SDK fetches exactly one token and both calls succeed.
2. **Given** a cached token the server rejects with 401, **When** a GET, validate or lookup start
   is made, **Then** the SDK discards that token, fetches a new one and repeats the call once; a
   second 401 surfaces as an `auth` error. A 401 on send is never repeated and surfaces as `auth`
   with `outcome: 'not_sent'`.
3. **Given** a channel list call without an agreement id, **When** it returns, **Then** the result is
   labelled as the client-wide catalogue, distinct from the agreement-specific list returned when an
   agreement id is given.
4. **Given** the API returns a channel name the SDK does not know, **When** channels are listed,
   **Then** the unknown name is kept and flagged, not rejected.
5. **Given** an access token whose scope claim is an array (not the space-separated string the
   OAuth standard describes), **When** the developer asks which scopes the client holds, **Then** the
   SDK reports them correctly from either form.
6. **Given** the example-document endpoint answers with either a JSON object or a JSON string that
   encodes the object, **When** the developer fetches it, **Then** both forms yield the same object.
7. **Given** a working client, **When** the developer reads API info, templates (invoices) or
   layouts (letters), **Then** each returns its typed response; API info exposes the lifecycle
   state (`active`, `deprecated`, `retired`, or an unknown value kept as is) so a consumer can alert
   on deprecation.

---

### User Story 2 - Validate an invoice with a server dry run (Priority: P1)

A developer builds an invoice document and asks the SDK to validate it. The SDK first runs certain
local checks, then calls the server's dry run, and returns either success (with the normalised
document the server echoes) or a structured list of violations, each naming the rule id, the field
path and the criteria that failed.

**Why this priority**: Validation without side effects is the main way integrators discover the
API's hidden rules, and it is safe in PROD.

**Independent Test**: Against a local test server, submit a synthetic document that violates two
rules; confirm the result lists two violations with rule ids, JSON-style field paths and criteria,
and that no identity value from the server's error text appears anywhere in the error's message or
serialised form.

**Acceptance Scenarios**:

1. **Given** a document without an agreement id, **When** the developer validates it, **Then** the SDK
   refuses before any request with a `request_invalid` error naming the field (the server would
   otherwise invent an agreement id and answer a misleading "agreement not found").
2. **Given** a document whose consignment id is shorter than 10 or longer than 50 characters,
   **When** validated, **Then** the SDK refuses locally with `request_invalid`.
3. **Given** a valid document, **When** the developer validates it, **Then** the SDK sends the dry run
   with a freshly generated throw-away consignment id instead of the caller's, because the server
   reserves every consignment id it sees (dry runs included) and a later real send with that id
   would be refused as a duplicate. The result says which id was used.
4. **Given** the server answers the dry run with a JSON string that encodes the result object,
   **When** the result is read, **Then** it is unwrapped and parsed like a plain object.
5. **Given** the server answers 400 with a composite fault whose fault codes are empty, **When** the
   SDK maps it, **Then** each violation is derived from the parameter/value pairs: rule id, optional
   template/channel tag, field path, and the list of criteria.
6. **Given** a violation value that contains the server's internal rule-engine exception text,
   **When** mapped, **Then** that text is removed from the criteria and the violation is flagged as a
   server-side fault rather than a caller error.
7. **Given** the server answers 400 in the framework "problem details" shape (binding errors on
   malformed values), **When** mapped, **Then** the SDK returns a `bad_request` error that lists the
   field names (with any `$.` JSON-path prefix stripped, and the generic "dto" key dropped when a
   real field is named) and keeps the trace id.
8. **Given** an unknown or wrong agreement id, **When** validated, **Then** the SDK returns
   `agreement_not_found`, and neither the agreement id nor the client id from the server's message
   appears in the error message, enumerable properties or serialised output.
9. **Given** a PROD dry-run answer that does not prove it was a test (missing or false test marker),
   **When** received, **Then** the SDK returns a `not_dry_run` error instead of success.
10. **Given** a letter instead of an invoice, **When** the developer validates or sends it, **Then**
    the same local checks, dry-run guarantee, throw-away consignment id, error mapping and send
    outcome rules apply, with letter-specific request and response types.

---

### User Story 3 - Send an invoice exactly once (Priority: P1)

A developer sends a validated document for delivery. The SDK sends it once, never retries it
automatically, and tells the developer clearly whether it was accepted, refused as a duplicate,
refused as invalid, or ended in an unknown state.

**Why this priority**: Sending is the purpose of the integration; double-sending or silently losing
an invoice is the most expensive failure.

**Independent Test**: Against a local test server, send a document, send it again with the same
consignment and agreement ids, and cancel a third send mid-flight; confirm an accepted receipt,
a `conflict` error, and a `cancelled` error with `outcome: 'unknown'` respectively, with exactly
one request per send.

**Acceptance Scenarios**:

1. **Given** a valid document, **When** the developer sends it and the server answers 201, **Then**
   the SDK reports acceptance (the server returns no document id).
2. **Given** a consignment id and agreement id pair already accepted within the server's duplicate
   window, **When** sent again, **Then** the SDK returns a `conflict` error whose message does not
   contain either id, and documents that the window is 35 days in PROD and 7 days in TEST, test-flag
   sends included.
3. **Given** a send that fails validation (400), **When** the developer fixes the document and sends
   again with the same consignment id, **Then** the server accepts it (a refused send does not reserve
   the id) and the SDK does not block it.
4. **Given** a send whose response is lost after the request left (network reset, timeout), **When**
   the SDK reports the failure, **Then** the error (`timeout` or `upstream`) carries
   `outcome: 'unknown'`, so the developer can safely resend with the same consignment id and treat
   a `conflict` as "already received".
5. **Given** the caller aborts before the request is sent, **When** the send is cancelled, **Then**
   nothing is sent and the SDK throws `cancelled` with `outcome: 'not_sent'`.
6. **Given** a document that will be tracked later, **When** the developer sends it, **Then** the SDK
   lets the developer set an external document reference that Track & Trace can search by, because
   the send response carries no tracking id.
7. **Given** a document with an embedded PDF, **When** it is accepted, **Then** the receipt lists
   the attachment's file name, size and SHA-256, equal to the digest the PDF helper returned for the
   same bytes; the same list is on any error the send throws.

---

### User Story 4 - Read rules and validate offline (Priority: P2)

A developer fetches the validation rules for a channel (and layout template), and checks a document
against them locally without a network call. The SDK returns findings it is certain of and readable
hints per rule; anything it cannot evaluate with certainty is left to the server dry run.

**Why this priority**: The server reports violations in layers (fixing one batch reveals the next),
so a local pre-check saves round trips; but it is an optimisation over Story 2.

**Independent Test**: Parse a synthetic rule tree covering every known criterion kind, run the local
check on a synthetic document with known violations, and confirm exactly those findings appear and
no finding is produced for a deliberately incompatible pattern.

**Acceptance Scenarios**:

1. **Given** a rule tree, **When** parsed, **Then** each criterion string is classified into one of the
   known kinds (required, optional, required-when, optional-when, invalid-when, array, array-items,
   valid-items list, valid-templates, valid-channels, valid-default-channel, exact-casing, numeric,
   decimal, min/max value, max count, unique, date-not-in-past, start-not-after-end date and time,
   file name, cannot-be-combined-with, has-dependencies (any/all required), validation-criteria code,
   expected pattern) and any other text becomes `unknown` with the rule id kept.
2. **Given** parameter paths in PascalCase with `[]` array markers, **When** rules are parsed,
   **Then** each rule also carries the matching camelCase JSON path used in request bodies.
3. **Given** a pattern written for the server's regular-expression dialect that does not compile, or
   that compiles but may behave differently in JavaScript, or that risks catastrophic backtracking,
   or that exceeds 500 characters, **When** the local check meets it, **Then** it produces no finding
   for that rule.
4. **Given** min/max criteria that carry the server's full decimal range (no real constraint),
   **When** hints are built, **Then** they are suppressed.
5. **Given** the developer asks for rules of a channel without naming a template, **When** fetched,
   **Then** the SDK requests template 0 by default, because template-dependent rules (for example
   the mandatory embedded PDF attachment for layout templates) are otherwise omitted.
6. **Given** a rules answer, **When** returned, **Then** the SDK documents that rules depend on the
   caller's contract and must be cached per environment, agreement, channel and template, and that
   the channel list in the rules answer is not the contract's channel list.
7. **Given** a field the rules mark as a list although it is a single string inside a list item,
   **When** the local check runs, **Then** the array mark is not enforced.

---

### User Story 5 - Find which channels can reach a recipient (Priority: P2)

A developer asks Channel Lookup whether candidates (personal or organisation numbers, or richer
recipient data in the extended lookup) can be reached in digital channels, starts the lookup, reads
the result, and gets one clear answer per candidate and channel.

**Why this priority**: Needed to choose a delivery channel before sending, but independent of the
send path.

**Independent Test**: Against a local test server, start a plain lookup for three synthetic
candidates in two channels where one channel is not configured; confirm a per-candidate boolean for
the configured channel and a `not_configured` reason for the other.

**Acceptance Scenarios**:

1. **Given** a plain lookup, **When** the result arrives, **Then** the SDK turns the server's
   "matched candidates only" answer into one available/not-available answer per input candidate,
   comparing spelling-insensitively.
2. **Given** a channel whose result carries the sentence that the channel is not configured for this
   client, **When** mapped, **Then** the channel is reported as failed with reason `not_configured`;
   any other channel error is reported with reason `error`; an empty error string means success.
3. **Given** a plain-lookup result id that is unknown or not completed yet, **When** read, **Then** the
   server answers 404 and the SDK returns the `pending` state without relaying the message (it
   echoes the id).
4. **Given** an extended lookup request with no candidates, an empty or duplicate reference id, or a
   candidate without any recipient data, **When** started, **Then** the SDK refuses locally with
   `request_invalid` naming top-level fields only.
5. **Given** an extended lookup result that is not ready, **When** read, **Then** the server answers
   400 "invalid lookup" (not the documented 404), identical to an unknown id; the SDK returns the
   `pending` state and its wait helper keeps polling within the caller's limit (default 10
   attempts, 1 second apart), then reports `pending` once the limit is reached.
6. **Given** an extended lookup answer, **When** mapped, **Then** each reference id gets its available
   and not-available channels, a channel listed in channel errors is reported once as failed rather
   than per candidate, and a reference id the server did not answer is marked missing.
7. **Given** any lookup, **When** it runs, **Then** candidates and recipient data travel only in the
   request body and never appear in URLs, errors or SDK log events.
8. **Given** a lookup result id that is not a UUID, **When** read, **Then** the SDK refuses locally
   with `request_invalid` (the server would answer 400 "invalid lookup id"); UUIDs are accepted in
   any letter case.

---

### User Story 6 - Track a sent document (Priority: P2)

A developer searches Track & Trace by invoice number, external document reference or a document id
from an earlier answer, reads a document's history, and gets one outcome per channel and per
document: delivered, in progress, refused, failed or unknown.

**Why this priority**: Closes the loop after sending; operators need it to answer "did it arrive?".

**Independent Test**: Map a set of synthetic Track & Trace answers covering each status vocabulary,
a fallback from an electronic channel to paper, and an empty result; confirm the outcomes.

**Acceptance Scenarios**:

1. **Given** a search with zero or more than one of invoice number, external reference and document
   id, **When** called, **Then** the SDK refuses locally with `request_invalid`.
2. **Given** a search that matches nothing, **When** the server answers with a null document list,
   **Then** the SDK returns an empty page, not a schema error.
3. **Given** a document with a per-channel status, **When** mapped, **Then** the status is classified
   case- and whitespace-insensitively: delivered (Delivered, VerifiedDelivered, Opened, payment and
   sign-order states, FeedbackReceived), refused (Rejected), failed (Cancelled and any file-level
   failure state), in progress (Registered and every print, enveloping, reprint and post-processing
   state), else `unknown` with the raw status kept.
4. **Given** a document delivered by fallback (rejected in the first channel, delivered in the
   last), **When** the document outcome is computed, **Then** the last channel decides the outcome.
5. **Given** an invoice number that was resent after a rejection, **When** searched, **Then** the SDK
   returns all matching documents, never assuming exactly one.
6. **Given** Track & Trace channel names, **When** returned, **Then** they are passed through as the
   tracking vocabulary, never compared with or mapped to API Omni channel names.
7. **Given** a channel status that is neither an exact known status name nor a single word of
   letters (1–64), **When** returned by the tracking outcome helper, **Then** the status is
   replaced with `other`, because free text may contain recipient data; status comments
   (`statusComments`) and history messages never appear in helper output; the raw search and history operations
   return both unchanged. There is no separate history helper.
8. **Given** several documents for one invoice number (a resend creates a new document), from one
   search page or collected across pages, **When** the latest document is picked, **Then** the document with the latest
   `lastChange` is returned (on equal times the later one in server order); when any document lacks
   a readable `lastChange` the last document in server order is returned; no documents returns
   nothing (D-TT-RESEND-NEW-DOCUMENT).

---

### User Story 7 - Cancel any call (Priority: P3)

A developer passes an abort signal to any SDK call and the call stops promptly when it fires.

**Why this priority**: Needed for request timeouts and shutdowns in services, but every other story
works without it.

**Independent Test**: For each operation, abort mid-flight against a slow local server and confirm
a `cancelled` error within a short bound, and that a shared token fetch in progress continues for
other callers.

**Acceptance Scenarios**:

1. **Given** an in-flight read, **When** the caller aborts, **Then** the call rejects with `cancelled`
   and the underlying request is aborted.
2. **Given** two calls waiting on the same token fetch, **When** one caller aborts, **Then** the other
   still receives the token.
3. **Given** a send that has already been transmitted, **When** the caller aborts, **Then** the SDK
   throws `cancelled` with `outcome: 'unknown'` rather than `'not_sent'` (see Story 3).

---

### Edge Cases

- An unknown route answers 404 with a plain-text gateway body ("no mapping rule matched"); the SDK
  reports `route_not_found` (a configuration or version problem), distinct from the JSON 404
  `agreement_not_found`.
- With TLS 1.3 a rejected client certificate surfaces as a connection reset after the handshake,
  not as a TLS error. A reset before the first successful response on a connection is reported as
  `tls`; after that, as `upstream`. Real TLS and certificate error codes are always `tls`.
- The token endpoint authenticates the client with HTTP Basic credentials over mutual TLS and
  ignores the grant type; an unknown client answers 403 and missing credentials 400, both reported
  as `auth`.
- The token endpoint ignores requested scopes; the token always carries the client's full scope
  set. The SDK reports the granted scopes from the token and never relies on requesting narrower
  ones.
- Tokens may omit optional claims (for example the customer claim) depending on the environment
  and client; nothing in the SDK depends on them.
- An opaque (non-JWT) access token still works; scopes are then unknown and expiry comes from the
  token response.
- Some rule answers exceed 200 KB and calls take up to about one second; hence the defaults of
  FR-039 (4 MB, 30 seconds).
- 429 responses carry a retry-after hint in seconds or as a date; the SDK exposes it in
  milliseconds and does not retry on its own.
- The query-string guard for "test" (dry-run) flags matches the server's case-insensitive,
  first-value binding: the SDK never lets a caller-supplied query smuggle a second, differently
  cased `test` key into a dry run.
- A test-flag send to PROD is not a dry run: once processed it reaches a real channel and reserves
  the consignment id for 35 days. Only the validate dry run is side-effect free.
- Error bodies embed client ids, agreement ids, correlation ids and request GUIDs in free text; no
  SDK error message, enumerable property, serialisation or inspection output contains them.
- Example documents from the server contain placeholder values and a placeholder agreement id; they
  are shape templates and must not be sent as-is.
- Timestamps must be `YYYY-MM-DDTHH:mm:ssZ` with a literal `Z`, no milliseconds and no offset;
  dates must be `YYYY-MM-DD`; postal zones digits only; phone numbers E.164 without spaces;
  bank-account and organisation numbers digits only. Timestamp and date formats are checked
  automatically before validate and send (FR-008); the channel-dependent rules are checked by the
  opt-in rule-tree helper.

## Requirements *(mandatory)*

### Functional Requirements

**Connection and authentication**

- **FR-001**: The SDK MUST let a developer create a client for exactly one environment (TEST or
  PROD) from a client id, client secret, client certificate, private key and optional key
  passphrase. Certificate and key MUST be accepted either as file paths (read once at client
  creation) or as in-memory PEM text or bytes. At client creation the SDK MUST check that the
  files are readable, the key opens with the passphrase, the key matches the certificate and the
  certificate has not expired, and throw `config` otherwise. The SDK MUST NOT read environment
  variables; documentation examples use visibly fake values (for example `/path/to/client.pem`).
- **FR-002**: The SDK MUST obtain access tokens with the client-credentials grant over mutual TLS,
  cache them, renew them before expiry, share one in-flight fetch between concurrent callers, and on
  a 401 from an API call invalidate only the token that was rejected and repeat the call once for
  GET operations, validate and the lookup starts, never for send.
- **FR-003**: The SDK MUST expose the scopes the current token grants, accepting the scope claim as
  either an array or a space-separated string.
- **FR-004**: The SDK MUST allow the developer to replace credentials (for example after
  certificate rotation) without recreating the client and without failing in-flight calls.

**API Omni**

- **FR-005**: The SDK MUST provide: API info (which also serves as the health and lifecycle
  signal), and for each document type (invoices and
  letters) channel list (client-wide or per agreement), templates (invoices) or layouts (letters),
  rules, example document, validate (dry run) and send. Requirements FR-006 to FR-010 apply to both
  document types.
- **FR-006**: Validate MUST always be a dry run; the SDK MUST offer no way to turn it into a real
  send, and MUST return `not_dry_run` when a PROD answer does not prove a dry run.
- **FR-007**: Validate MUST substitute a generated throw-away consignment id for the caller's and
  report the id it used.
- **FR-008**: Before validate or send, the SDK MUST check locally that the agreement id is a UUID,
  the consignment id is 10 to 50 characters, and the document has a header and its document-type
  body part (invoice or letter), the header timestamp (when present) has the form
  `YYYY-MM-DDTHH:mm:ssZ` (literal `Z`, no milliseconds, no offset), and every date field the SDK
  types as a date (when present) has the form `YYYY-MM-DD`, and
  refuse with `request_invalid` naming only the failing field names.
- **FR-009**: Send MUST issue exactly one request, MUST never be retried or replayed (including
  after a 401). It MUST resolve to a send receipt only on 201 and otherwise throw a typed error
  carrying `outcome: 'not_sent'` (the request never left, or the server answered and refused it)
  or `outcome: 'unknown'` (the request left and no answer arrived: timeout, reset, abort, 5xx).
  The receipt is `{ status: 'accepted', consignmentId, externalDocId?, attachments }` where
  `attachments` lists `{ filename, sha256, size }` (size and SHA-256 of the decoded bytes) for every
  embedded file in the body exactly as sent; errors thrown by send carry the same `attachments`
  list, so an `unknown` outcome can still be matched to the archived file. The SDK MUST NOT store
  or upload documents or attachments anywhere.
- **FR-010**: The SDK MUST accept response bodies that are either JSON objects or JSON strings
  encoding objects for the example-document and validate operations.
- **FR-011**: Channel names MUST be returned as given; names outside the known set are kept and
  flagged.

**Rules and local validation**

- **FR-012**: The SDK MUST parse rule trees (one level of dependencies) into rules with id, tag,
  PascalCase parameter path, camelCase JSON path, classified criteria, readable hint text and
  dependency references.
- **FR-013**: The SDK MUST provide an offline check of a document against parsed rules that returns
  only certain findings, each with rule id, JSON path and a fixed-template message.
- **FR-014**: The offline check MUST return no finding for unknown criterion kinds, uncompilable or
  dialect-divergent patterns, patterns over 500 characters, patterns at risk of catastrophic
  backtracking, and any match that exceeds a time budget.
- **FR-015**: The SDK MUST provide a helper that formats a date-time in the timestamp form the API
  accepts (literal `Z`, no milliseconds).
- **FR-016**: Rules requests MUST default to template 0 when no template is given.

**Channel Lookup**

- **FR-017**: The SDK MUST provide start and read for the plain lookup and for the extended lookup,
  plus a wait helper that polls a result with a caller-set attempt limit and interval (defaults: 10
  attempts, 1 second) and honours cancellation. A read resolves to either the result or a `pending`
  state; "not ready" and "unknown id" are indistinguishable at the server and both are `pending`.
- **FR-018**: The SDK MUST validate lookup requests locally (non-empty, bounded candidate count and
  length, unique reference ids, recipient data present, known recipient keys only) before any
  request.
- **FR-019**: The lookup mapping helper MUST turn lookup answers into per-candidate, per-channel
  results with failure reasons `not_configured` or `error`, never returning vendor error
  sentences. The raw read returns the vendor answer as typed.
- **FR-020**: Lookup candidates and recipient data MUST travel only in request bodies.

**Track & Trace**

- **FR-021**: The SDK MUST provide document search by exactly one of invoice number, external
  document reference or document id (with paging and an optional tracking-channel filter), and
  document history by document id.
- **FR-022**: The SDK MUST classify per-channel and per-document outcomes as specified in Story 6
  and the outcome helper keeps a channel's raw status only when it is an exact known status
  name or a single word of letters (1–64); any other status is replaced with `other` (Story 6 #7).
- **FR-023**: The tracking outcome helper MUST build its results only from an allow-list of
  fields, so fields the server adds later cannot leak recipient data into logs or user interfaces
  fed by the helper. The raw search and history operations return the full typed response, and
  their documentation states that it can contain recipient data.

**Errors, cancellation, observability**

- **FR-024**: Every failure MUST be an SDK error with a stable `kind` from a documented list
  covering at least: config, tls, auth, forbidden, agreement_not_found, route_not_found,
  bad_request, validation_failed, conflict, rate_limited, upstream, timeout, too_large, schema,
  token_format, request_invalid, not_dry_run, cancelled.
- **FR-025**: Errors MUST carry HTTP status, trace id and operation name where known, plus
  kind-specific structured details (violations, field names, retry-after); error messages MUST be
  fixed templates; raw vendor payloads MUST be non-enumerable and excluded from serialisation and
  inspection. Every error MUST also expose `retryable: boolean`: true for `timeout`, `rate_limited`,
  `upstream` (5xx, 408 and network resets after a successful response); false for every other
  kind. For `send`, a retryable error means "resend with the same
  consignment id".
- **FR-026**: Every operation MUST accept an abort signal; aborting MUST abort the underlying
  request and reject with `cancelled`, except that work shared by several callers (token fetch)
  continues for the others. For `send`, the `cancelled` error carries the outcome per FR-009.
- **FR-027**: The SDK MUST NOT log by default and MUST NOT depend on a logging library; it MUST
  offer an optional hook that receives per-request events (operation, status, duration, error
  kind, whether a 401 replay happened) containing no credentials, tokens, identity ids, candidates
  or document content. The documentation MUST show how to connect the hook to an application
  logger and how HTTP spans come from the HTTP layer's diagnostics events through standard
  OpenTelemetry instrumentation, without SDK code. Send events also carry the attachment digests
  and sizes. The documentation MUST define stable metric names and attributes
  (`stralfors.client.request.duration` histogram and `stralfors.client.request.errors` counter,
  attributes `operation`, `http.status`, `error.kind`, `retried`) and include compiled recipes that
  feed them from the hook into OpenTelemetry metrics and into Prometheus; the core package MUST NOT
  depend on either.
- **FR-028**: Responses MUST be schema-checked leniently (unknown fields kept); a response that
  does not match the expected shape MUST surface as `schema` naming paths only, never values.
- **FR-029**: Send MUST work the same in TEST and PROD, with no extra opt-in; the environment is
  chosen once when the client is created. The documentation MUST state that a test-flag send to
  PROD is not a dry run (it is processed and reserves the consignment id) and that validate is the
  only side-effect-free check.
- **FR-030**: Every public operation MUST have exported TypeScript types for its inputs, results and
  errors, and TSDoc comments from which an API reference is generated. The repository MUST also
  provide a README (install, quickstart, credentials, PROD warning, error handling and resend) and
  guides for sending and idempotency (including archiving attachments before send, keyed by
  digest and consignment id, and matching them to receipts), validation (automatic checks, rule-tree helper, dry run),
  Channel Lookup, Track & Trace, and logging and tracing, plus `CHANGELOG.md`, `SECURITY.md` and
  `CONTRIBUTING.md`. Every code example in the documentation MUST compile in CI against the
  public types, using synthetic values only.
- **FR-031**: The public types MUST let the compiler catch misuse: errors narrow to their
  kind-specific details by `kind`; send errors expose `outcome` as the closed union
  `'not_sent' | 'unknown'`; lookup read results are a closed union of result and `pending` a
  consumer can handle exhaustively; a Track & Trace search with zero or several keys, and a validate or send without an
  agreement id or consignment id, do not compile; public result types match the runtime schemas
  that check responses.
- **FR-032**: The SDK MUST run on Node.js 24 or later and be usable from both ESM (`import`) and
  CommonJS (`require`) consumers, with full typings in each; an exported type guard MUST recognise
  SDK errors from either build, since a process may load both. The published type declarations
  MUST work for consumers on TypeScript 6.0 and later; TypeScript 7 support is verified by a
  non-blocking check until its tooling supports the required checks, then becomes required.
  Browsers and edge runtimes are unsupported because mutual TLS needs Node's TLS stack, and the
  SDK MUST fail at client creation with a `config` error when run elsewhere.
- **FR-033**: The repository MUST include an opt-in live check that a maintainer runs locally
  against the TEST environment with their own credentials; it calls read and dry-run operations
  only and prints response shapes, counts and error kinds, never payloads or identifiers.
- **FR-034**: Every endpoint in scope MUST be callable as a raw typed operation that returns the
  full typed response (unknown fields kept). Helpers (local check, lookup mapping, tracking
  outcomes, wait) MUST be optional and built only on raw typed operations. Raw operations never run
  helpers implicitly; the only checks they run automatically are the request checks of FR-008 and
  FR-018.
- **FR-035**: The SDK MUST export the base URLs of the TEST and PROD environments and the path of
  every endpoint in scope as named constants, and build every URL itself; callers never assemble
  paths. The base URL MUST be overridable per client (for tests and mocks). Path segments with
  meaning (such as the test flag of send) MUST be typed options, never string fragments; send
  takes `test: boolean` (default false).
- **FR-036**: Request and response types MUST cover the whole v2 document, including the invoice
  body fields used by structured electronic channels (parties, payment means, tax totals, monetary
  totals, attachments, billing references) and the channel metadata of every Omni channel, not only
  the fields a paper letter needs.
- **FR-037**: The SDK MUST export named constants for the closed value lists that requests use:
  Omni channel names, lookup channel names, invoice type codes, payment means codes, identifier
  scheme ids, postal classes, template standard ids, Track & Trace status names and the API
  lifecycle states of API info (`active`, `deprecated`, `retired`, with unknown values kept).
- **FR-038**: The SDK MUST provide optional helpers for the formatting rules every caller otherwise
  re-implements: the timestamp format (FR-015), stripping spaces and dashes from postal zones,
  account numbers and organisation numbers, and building a PDF attachment entry (file name, media
  type, base64 content) from bytes, returned together with its `sha256` and `size` so the caller
  can key an archive copy by the same digest the send receipt reports.
- **FR-042**: The client MUST offer an optional request-size limit for send and validate (off by
  default). When set, a body larger than the limit is refused locally with `request_invalid`
  before any request, naming the largest attachments by file name and size. The vendor's own
  limit is recorded in the drift record once known.
- **FR-043**: The SDK MUST provide an optional helper that picks the latest of a list of tracked
  documents as specified in Story 6 #8, and the raw document type MUST name the optional
  `lastChange`, `fileId` and `documentKeyId` fields and the channel's optional `deliveryTime` and
  `pages` fields.
- **FR-039**: Every request MUST have a timeout (default 30 seconds) and every response a size limit
  (default 4 MB), both configurable per client and per call; exceeding them raises `timeout` or
  `too_large`.
- **FR-040**: The repository MUST keep a drift record: one entry per known difference between the
  vendor documentation and observed API behaviour, stating what the docs say, what the API does
  and how the SDK handles it, written as generic facts (constitution VII). Every local check and
  every error-mapping special case MUST reference its drift entry by a stable id, and its tests
  MUST name that id.
- **FR-041**: Beyond unit, integration (local mutual-TLS server), type and mutation tests, the
  repository MUST have: (a) a consumer matrix that installs the packed package into ESM and
  CommonJS projects on Node.js 24 and the latest Node.js, compiled with TypeScript 6.0, the latest
  6.x and (non-blocking) 7; (b) property-based tests showing that the criterion parser, error
  mapping and local check never throw on arbitrary input, the local check never rejects a value
  that satisfies its pattern, and no planted identity value ever reaches error output; (c) a
  contract drift check, run locally or nightly and never committing vendor files, that compares the
  hand-written types with the vendor OpenAPI specs fetched into the gitignored folder and reports
  added, removed or retyped fields.

### Key Entities

- **Client**: one environment plus one credential set; holds the token cache and connection.
- **Credentials**: client id, secret, certificate, private key, optional passphrase; never logged.
- **Agreement (action id)**: the contract a document is sent under; decides which channels and
  rules apply.
- **Invoice document / letter document**: header (channel priority, template or layout, channel
  metadata, tracking reference) and an invoice or letter body, plus top-level agreement id and
  consignment id.
- **Consignment id**: caller-chosen idempotency key; unique per agreement within a time window.
- **Rule / Criterion**: one validation rule for a field path with classified criteria and
  dependencies.
- **Finding / Violation**: a failed rule, locally (finding) or from the server (violation), with
  rule id, path and criteria.
- **Lookup request / result**: candidates or recipient data per channel, and per-candidate
  availability.
- **Tracked document / channel outcome**: a Track & Trace document with its channels and derived
  outcomes.
- **SDK error**: typed failure with stable kind and safe details.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A developer with valid credentials completes a first successful dry-run validation
  within 30 minutes of installing the SDK, using only its README.
- **SC-002**: 100% of the hidden validation rules listed in the repository's drift record that are
  channel-independent and certain are caught locally before any request.
- **SC-003**: The offline check produces zero findings on every synthetic document that the
  recorded server behaviour accepts (no false rejections) across the test corpus.
- **SC-004**: Across the full test suite, no planted identity value (client id, agreement id,
  correlation id, request GUID, candidate number) appears in any error message, serialisation,
  inspection output or log event.
- **SC-005**: A cancelled call settles within 100 ms of the abort in tests against a stalled
  server.
- **SC-006**: A burst of 100 concurrent calls on a fresh client causes exactly one token request.
- **SC-007**: Every send results in exactly one request in all tested failure paths (401, timeout,
  reset, abort, 5xx).
- **SC-008**: Mutation score on core logic modules meets the configured threshold (constitution V).
- **SC-009**: The repository passes the public-safety check (no vendor specs, no secrets, no
  denylisted identifiers) on every commit.
- **SC-010**: Every public operation has type tests, the committed public API report matches the
  build, the published package resolves its types for both ESM and CommonJS consumers on
  TypeScript 6.0 and later, and type coverage is 100% for the public API surface.
- **SC-011**: Every code example in the documentation compiles in CI, and the generated API
  reference covers 100% of public exports.

## Assumptions

- API Omni version 2 only; version 1 is retired by the vendor and out of scope.
- Other Stralfors API families are out of scope for this feature; each later feature adds one
  family as a typed client following the same pattern.
- The undocumented behaviour recorded so far was observed on invoice endpoints; letters are
  assumed to behave the same (shared validation engine and error format) until the opt-in live
  check confirms or refutes it, and any difference is recorded as a drift fact.
- The EDI-specific tracking service is out of scope; senders through API Omni use Track & Trace.
- One client instance serves one environment and one credential set; applications that need several
  (for example per country) create several clients. Agreement ids are passed per call.
- The SDK does not cache rules; it documents the cache key (environment, agreement, channel,
  template) so consumers can cache. A built-in cache can be added later without breaking changes.
- The SDK applies no automatic retries except the single token-refresh retry after a 401 (FR-002),
  and no
  concurrency cap; consumers own retry and rate policy.
- Per-channel deep rules (Kivra, Digipost, eInvoice, EDI attachments) are covered by the rule-tree
  offline check, not by hand-written checks, in this feature.
- The server's dry run is authoritative; the local check is an optimisation.
- Some environments do not serve every API (for example the extended lookup is served only in PROD,
  and channel availability depends on the client's configuration); the SDK exposes all operations in
  both environments and reports the server's answer.
- Base URLs for TEST and PROD are the vendor's public hosts and can be overridden for tests.
- Public types are hand-written (constitution I); vendor OpenAPI specs are fetched only into a
  gitignored folder for a local drift check, and no part of them is committed or published.
- The SDK is distributed as a scoped, Apache-2.0 npm package described as unofficial. The release
  pipeline (CI publishing, Changesets, package-contents check) is a separate feature; this feature
  only keeps the package publishable (explicit file allowlist, `engines`, type entry points).
