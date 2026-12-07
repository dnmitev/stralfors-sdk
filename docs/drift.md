# Drift record

Known differences between the vendor documentation and the API's observed behaviour, written as
generic facts (FR-040, ADR 0016). Code and tests cite each entry by its id.

Each entry has a `check:` field:

- `automatic`: a local check the SDK runs before sending;
- `rule-tree`: enforced only through the optional rule-tree helper;
- `mapping`: handled when the SDK maps a response or an error;
- `none`: the SDK simply does the right thing; nothing to check.

## D-TOKEN-BASIC

- documented: OAuth 2.0 client credentials at `/v1/oidc/token`.
- observed: the token endpoint authenticates the client with HTTP Basic (`client_id:client_secret`)
  and refuses bad credentials with 400, 401 or 403.
- SDK handling: sends HTTP Basic; every refusal from the token endpoint is `auth` with its status.
- tests: test/unit/token.test.ts
- check: none

## D-TOKEN-GRANT-IGNORED

- documented: the client requests a grant type and the scopes it needs.
- observed: the token always carries the full scope set configured for the client; a requested
  scope is ignored.
- SDK handling: sends the standard `grant_type=client_credentials` form body and requests no scope.
  A narrower client must be issued by the vendor.
- tests: test/unit/token.test.ts
- check: none

## D-TOKEN-SCOPES

- documented: the access token is opaque; OAuth 2.0 defines `scope` as a space-separated string.
- observed: the access token is a JWT whose `scope` claim is an array of strings.
- SDK handling: reads `scope` as an array or a space-separated string; an opaque token yields no
  scopes and its expiry comes from `expires_in`. Signatures are never checked.
- tests: test/unit/token.test.ts
- check: mapping

## D-TLS-RESET

- documented: a rejected client certificate fails the TLS handshake.
- observed: under TLS 1.3 the client side of the handshake completes before the server checks the
  client certificate; the rejection arrives as a connection reset. An ordinary keep-alive race
  produces the same reset.
- SDK handling: a reset is `tls` until the client has received one HTTP response, then `upstream`
  (retryable). Real TLS and certificate errors are always `tls`.
- tests: test/integration/transport.test.ts
- check: mapping

## D-ROUTE-404

- documented: 404 means the resource was not found.
- observed: paths the gateway does not route answer 404 with a short plain-text body; the API's own
  404 (unknown agreement) has a JSON body.
- SDK handling: 404 with a non-JSON body is `route_not_found`; with a JSON body
  `agreement_not_found`.
- tests: test/unit/errors.map.test.ts
- check: mapping

## D-OMNI-FAULT-PARAMS

- documented: a composite fault lists faults with a fault code and string parameter values.
- observed: fault codes are empty; each reason is a `{ param, value }` pair where `param` is
  `#<ruleId>[:<tag>]:<path>` and `value` holds the rule's criteria joined by ` | `. When the
  vendor's rule engine fails, the value carries an `Unexpected error occurred ...` text that may
  embed identifiers.
- SDK handling: `validation_failed` with `violations` (`ruleId`, `tag`, `path`, `criteria`); engine
  exception text is removed from `criteria` and the violation is flagged `serverFault`. Raw faults
  stay readable but non-enumerable.
- tests: test/unit/errors.map.test.ts, test/unit/errors.canary.test.ts
- check: mapping

## D-OMNI-PROBLEM-DETAILS

- documented: 400 answers carry the vendor's error object.
- observed: a body the API cannot bind answers 400 `application/problem+json` with an `errors`
  map keyed by JSON path with a `$.` prefix, plus a generic `dto` key when the whole body failed to
  bind.
- SDK handling: `bad_request` with `fields` (prefix stripped, `dto` dropped when another field is
  named) and the `traceId`; the raw `errors` map is non-enumerable.
- tests: test/unit/errors.map.test.ts
- check: mapping

## D-OMNI-DOUBLE-ENCODED

- documented: some 200 bodies are objects.
- observed: some 200 bodies (validate, example document) arrive as a JSON string that encodes the
  object.
- SDK handling: a JSON string body that encodes an object or array is parsed again before the
  response schema runs (FR-010).
- tests: test/integration/transport.test.ts
- check: mapping

## D-OMNI-CHANNELS-SCOPE

- documented: the channels endpoint lists the channels available to the caller; the agreement id
  is optional.
- observed: without an agreement id the answer is the client-wide catalogue, which can be wider
  than what any single agreement allows; with an agreement id it lists the channels that agreement
  may use.
- SDK handling: `channels()` labels its result `scope: 'client'` without `actionId` and
  `scope: 'agreement'` with it. Only the agreement list answers "can this agreement send here".
- tests: test/integration/omni-reads.test.ts
- check: mapping

## D-OMNI-CHANNEL-CASING

- documented: channel names are listed as identifiers.
- observed: channel names are case-sensitive; a name with different casing is not the same channel.
- SDK handling: channel names are compared exactly. A listed name that matches a known name only
  when case is ignored is kept as given in `unknown`, never corrected.
- tests: test/integration/omni-reads.test.ts
- check: mapping

## D-OMNI-EXAMPLE-PLACEHOLDERS

- documented: the example document endpoint returns an example document for the given channels.
- observed: the answer is a full send request (`actionId`, `consignmentId`, `document`) with a
  placeholder agreement id and consignment id. Its values are placeholders (pattern texts, generic
  strings, placeholder ids); it is not a valid request and its leaves need not match their field
  types. It must never be sent as-is.
- SDK handling: `example()` checks only that `document` holds an object header and body part, and
  returns the send request as given; the ids pass through unchecked. It is a shape reference; the
  SDK never uses it to fill a request. A bare document answer is a `schema` error.
- tests: test/integration/omni-reads.test.ts
- check: none

## D-OMNI-MISSING-ACTION-ID

- documented: `actionId` is a required UUID naming the agreement.
- observed: validate checks the agreement before the body. A request without `actionId` is not
  refused as malformed; the server fills in a random id and answers 404 agreement not found, so the
  caller is told about a wrong agreement instead of a missing field.
- SDK handling: validate and send refuse a missing or non-UUID `actionId` locally with
  `request_invalid` naming `actionId`, before any request.
- tests: test/unit/omni-checks.test.ts, test/integration/validate.test.ts
- check: automatic

## D-OMNI-TIMESTAMP

- documented: the header `timeStamp` is a string in `yyyy-MM-ddTHH:mm:ssZ` form.
- observed: only that exact form is accepted: a literal `Z`, no milliseconds, no offset.
  `Date.toISOString()` output (with milliseconds) is refused. Date fields accept `YYYY-MM-DD` only.
- SDK handling: validate and send refuse any other header timestamp, and any body date field typed
  `IsoDate` that is not `YYYY-MM-DD`, with `request_invalid` naming the field.
- tests: test/unit/omni-checks.test.ts
- check: automatic

## D-OMNI-DRYRUN-RESERVES-ID

- documented: validate checks a document without creating anything.
- observed: the server reserves every consignment id it receives, dry runs included, so a later
  real send with the same consignment id and agreement can be refused as a duplicate.
- SDK handling: validate never sends the caller's consignment id. It sends a freshly generated
  throw-away id and reports it as `consignmentIdUsed`; the caller's request object is not changed.
- tests: test/integration/validate.test.ts
- check: none

## D-OMNI-LAYERED-FAULTS

- documented: validate reports the faults of a document.
- observed: faults are reported in layers. A document with gaps in its header gets only the header
  faults; the body, template and attachment faults appear on a later call once the header is fixed.
  One clean-looking fault list does not mean the rest of the document is valid.
- SDK handling: `validation_failed` reports the faults of one answer as given. Only a validate
  that resolves proves the document passes; the optional rule-tree helper can find more faults
  before the first call.
- tests: none; faults are passed through as given (see D-OMNI-FAULT-PARAMS)
- check: rule-tree

## D-OMNI-ENGINE-EXCEPTION

- documented: each fault names the rule the document breaks.
- observed: when the vendor's rule engine fails while evaluating a rule (for example on a missing
  object it expected), the fault's criteria end with an `Unexpected error occurred ...` exception
  text, which may embed request identifiers. The fault reflects an engine failure, not
  necessarily a broken rule.
- SDK handling: the exception text is removed from `criteria` and the violation is flagged
  `serverFault: true` (see D-OMNI-FAULT-PARAMS); the raw faults stay non-enumerable.
- tests: test/unit/errors.map.test.ts, test/integration/validate.test.ts
- check: mapping

## D-OMNI-DUPLICATE-WINDOW

- documented: the consignment id identifies a send; the duplicate check is not described.
- observed: the API keeps each (consignment id, agreement id) pair for 35 days on PROD and 7 days
  on TEST, test-flag sends included. Within that window the same pair is refused with 409, whose
  message embeds both ids; after it, the same pair is accepted again as a new send. A send refused
  with 400 does not reserve the pair, so a corrected resend with the same id is accepted.
- SDK handling: 409 is `conflict` with a fixed message and `outcome: 'not_sent'`; the vendor text
  stays in non-enumerable fields. After an `unknown` outcome, resending with the same consignment
  id is safe only within the window; `conflict` then means "already received".
- tests: test/integration/send.test.ts
- check: mapping

## D-OMNI-PROD-TEST-FLAG-REAL

- documented: the send path takes a `true`/`false` test flag.
- observed: on PROD a send with the test flag is still processed and can reach a real channel and
  recipient; it is not a dry run. Only validate is a dry run.
- SDK handling: `send` maps `test: true` to the `true` path segment and nothing else; it never
  treats a test-flag send as safe. Use `validate` for checks on PROD.
- tests: test/integration/send.test.ts
- check: none

## D-OMNI-SEND-NO-ID

- documented: send returns 201 on success.
- observed: the success answer carries no document or tracking id; the document is found later in
  Track & Trace by the request's own references.
- SDK handling: the receipt is built from the request: `consignmentId`, the header's
  `sTT.externalDocId` and the attachment digests. Only 201 counts as accepted; any other 2xx
  is `upstream` with outcome `unknown`, since the API's handling of it is not documented.
- tests: test/integration/send.test.ts
- check: none

## D-RULES-FREE-TEXT

- documented: rules carry criteria.
- observed: each criterion is free text with a keyword prefix (`Required`, `ValidItems: 380, 381`,
  `MaxCount: Maximum number of items is 3.`); values and limits sit inside the text.
- SDK handling: `parseRules` classifies criteria by prefix and parses values out of the text; text
  it cannot parse becomes `unknown`.
- tests: test/unit/rules.test.ts, test/property/rules.property.test.ts
- check: rule-tree

## D-RULES-CONTRACT-SPECIFIC

- documented: the rules endpoint describes the document rules.
- observed: rules, allowed channels and templates differ per agreement and per channel; a rule tree
  read for one client does not hold for another.
- SDK handling: rules are fetched at run time and returned as received; the SDK ships no static
  rule set. Cache them per environment, agreement, channel and template.
- tests: test/integration/rules.test.ts
- check: rule-tree

## D-RULES-TEMPLATE-HIDDEN

- documented: `templateStandardId` (invoices) and `layoutStandardId` (letters) are optional query
  parameters of the rules and example requests. Letters do not take `templateStandardId`. The
  rules answer names the field `templateStandardId` for both document types.
- observed: without it, template-dependent rules (for example the mandatory embedded PDF
  attachment of layout templates) are left out of the answer.
- SDK handling: `invoices.rules()` sends `templateStandardId=0` and `letters.rules()` sends
  `layoutStandardId=0` when none is given; the option name is typed per document type.
- tests: test/integration/rules.test.ts, test/integration/omni-reads.test.ts,
  test/types/standard-id.test-d.ts
- check: none

## D-RULES-DOTNET-PATTERNS

- documented: `ExpectedPattern` gives a regular expression.
- observed: the patterns use the server's .NET dialect: inline options, `\A`/`\z` anchors, Unicode
  `\w`/`\d`, `$` before a final line feed, class subtraction. Some do not compile in JavaScript,
  others compile with a different meaning.
- SDK handling: the local check skips patterns over 500 characters, with .NET-only syntax, that
  fail to compile or that risk catastrophic backtracking, and values outside printable ASCII where
  the dialects differ. Each match runs under a 20 ms budget (at most 500 timed matches per call);
  an overrun gives no finding.
- tests: test/unit/local-check.test.ts, test/property/rules.property.test.ts
- check: rule-tree

## D-RULES-UNKNOWN-KINDS

- documented: no list of criterion kinds.
- observed: new criterion texts appear without notice.
- SDK handling: an unrecognised criterion is `{ kind: 'unknown', raw }` with the rule id kept; it
  gets a hint naming the rule and never a finding.
- tests: test/unit/rules.test.ts, test/unit/local-check.test.ts
- check: rule-tree

## D-RULES-ARRAY-MARK

- documented: `ArrayExpected` marks a list.
- observed: single string fields inside a list item (such as `CustomData[].Key` or an attachment
  file name) carry the same mark.
- SDK handling: the list mark is shown as a hint and never enforced.
- tests: test/unit/local-check.test.ts
- check: rule-tree

## D-RULES-DECIMAL-BOUNDS

- documented: `MinValue` and `MaxValue` give bounds.
- observed: fields without a real bound carry the full decimal range
  (±79228162514264337593543950335).
- SDK handling: bounds at the full decimal range produce no hint; comparisons are exact decimal,
  never floating point.
- tests: test/unit/rules.test.ts
- check: rule-tree

## D-RULES-EXPECTED-PATTERN

- documented: a rule node carries `ExpectedPattern` next to its criterion list.
- observed: not observed. No rule tree seen so far has a rule-level pattern that differs from a
  pattern criterion, and no dry run has been seen rejecting a value only for a rule-level pattern.
- SDK handling: a rule-level pattern counts as a pattern criterion when the criterion list names
  none, under the same screens as D-RULES-DOTNET-PATTERNS (an unsafe or .NET-only pattern gives no
  finding). Low risk; revisit when a dry run shows the server ignoring a rule-level pattern.
- tests: test/unit/local-check-details.test.ts
- check: rule-tree

## D-RULES-KEY-CASING

- documented: request keys are camelCase; rule paths are PascalCase.
- observed: not observed. Some documented keys are not camelCase (for example a letter's
  `TypeCode`), and whether the server binds property names case-insensitively has not been seen.
- SDK handling: the local check treats an own key in any casing as present for `Required`,
  exclusivity and walking into containers; value checks run on the exact key only. This assumes
  case-insensitive binding on the server; if the server binds exactly, a miscased key gives no local
  finding and the dry run stays authoritative.
- tests: test/unit/local-check-audit.test.ts
- check: rule-tree

## D-RULES-PARTY-SEGMENT

- documented: UBL parties in a document are wrapped in a `party` object (for example
  `accountingCustomerParty.party.partyName`); `payeeParty` is flat.
- observed: rule-tree paths keep the wrapper as a `Party` segment, for example
  `Document.Invoice.BuyerCustomerParty.Party.PartyIdentification[].Id.SchemeId`.
- SDK handling: none needed. `toJsonPath` (`src/helpers/rules.ts`) only lower-cases the first
  letter of each segment, so the rule path maps to the wrapped JSON path
  (`document.invoice.buyerCustomerParty.party.partyIdentification[].id.schemeId`) that `localCheck`
  walks. A rule path without the segment would find no value and give no finding.
- tests: test/unit/rules.test.ts (path mapping); party rules in the accepted-document corpus of
  test/unit/local-check.test.ts (audit phase-10, finding 1)
- check: rule-tree

## D-LOOKUP-PENDING-404

- documented: reading a plain lookup result returns the result.
- observed: while the result is not ready, and for an unknown id, the read answers 404 with a JSON
  message that echoes the id. The two cases cannot be told apart.
- SDK handling: a 404 with a JSON body is `{ state: 'pending' }` without the message; a 404 with a
  non-JSON body is still `route_not_found` (D-ROUTE-404).
- tests: test/integration/lookup.test.ts
- check: mapping

## D-LOOKUP-EXTENDED-PENDING-400

- documented: reading an unknown extended lookup result answers 404.
- observed: while the result is not ready, and for an unknown id, the read answers 400 with the text
  "invalid lookup" (plain text or a JSON message). A 404 is not used.
- SDK handling: a 400 whose whole message is "invalid lookup" is `{ state: 'pending' }`; any other
  400 and any 404 are errors.
- tests: test/integration/lookup.test.ts
- check: mapping

## D-LOOKUP-ID-FORMAT

- documented: the result id is a string.
- observed: the id is a UUID; a non-UUID id answers 400 "invalid lookup id". UUIDs are accepted in
  any letter case.
- SDK handling: a read refuses a non-UUID id locally with `request_invalid` naming `correlationId`;
  the id is never placed in a URL unchecked.
- tests: test/unit/lookup-checks.test.ts
- check: automatic

## D-LOOKUP-MATCHED-ONLY

- documented: the plain lookup reports availability per candidate.
- observed: each channel lists only the candidates it matched, spelled as the server normalised them
  (for example without dashes or spaces, or in another letter case).
- SDK handling: the raw read returns the answer as typed; `mapLookup` gives one boolean per input
  candidate, comparing letters and digits only, ignoring case, and counts matched entries that
  match no input as `unrecognised`.
- tests: test/unit/lookup-map.test.ts
- check: mapping

## D-LOOKUP-NOT-CONFIGURED

- documented: a channel error is free text.
- observed: a channel that is not set up for the client carries a sentence saying the configuration
  is missing; other failures carry other sentences. An empty or null error means success.
- SDK handling: `mapLookup` and `mapExtendedLookup` report an error containing "configuration is
  missing" (any case) as `not_configured`, any other non-empty error as `error`, and never return
  the sentence.
- tests: test/unit/lookup-map.test.ts
- check: mapping

## D-LOOKUP-EXTENDED-PROD-ONLY

- documented: the extended lookup is part of the Channel Lookup API in every environment.
- observed: the extended lookup is served only in PROD.
- SDK handling: the operations exist in both environments; on an environment that does not serve
  them the server's answer is reported as an error.
- tests: none
- check: none

## D-TT-NULL-DOCUMENTS

- documented: a search answers a list of documents.
- observed: a search that matches nothing answers `documents: null` instead of an empty list.
- SDK handling: `tracking.search` returns `documents: []`; a missing `lastDocuments` is still a
  `schema` error.
- tests: test/integration/tracking.test.ts
- check: mapping

## D-TT-STATUS-VOCABULARIES

- documented: one list of status names.
- observed: channels report statuses from several vocabularies (delivery, payment, sign order,
  print production, file-level failures), in varying letter case and spacing; names outside the
  documented list appear.
- SDK handling: `channelOutcome` classifies ignoring case and whitespace, groups the sign-order,
  printing, enveloping, reprint and post-processing families by prefix, maps the `Test` status
  (a document sent as a test) to `in_progress`, and reports any other name as `unknown`.
  `trackedDocument` keeps a status as received only when it is a known name or a single word of up
  to 64 letters; any other status may be free text and is shown as `other`.
- tests: test/unit/tracking-map.test.ts
- check: mapping

## D-TT-CHANNEL-NAMES

- documented: channels are named.
- observed: Track & Trace channel names are a vocabulary of their own and do not match the API
  Omni channel names.
- SDK handling: tracking channel names are passed through unchanged and never compared with or
  mapped to API Omni names.
- tests: test/unit/tracking-map.test.ts
- check: none

## D-TT-PAPER-INVISIBLE

- documented: every channel's delivery is tracked.
- observed: paper delivery has no delivered state; a printed document stays in a production state
  after it leaves the print line.
- SDK handling: print production states are `in_progress`; the SDK never infers delivery from them.
- tests: test/unit/tracking-map.test.ts
- check: none

## D-TT-FALLBACK-LAST-WINS

- documented: a document has a status.
- observed: a document sent with fallback lists one entry per channel tried, in order; an earlier
  channel can be rejected while a later one delivered.
- SDK handling: `trackedDocument` takes the document outcome from the last channel; no channels is
  `unknown`.
- tests: test/unit/tracking-map.test.ts
- check: mapping

## D-TT-IDS-NOT-FROM-SEND

- documented: a sent document can be tracked.
- observed: the send answer does not carry the Track & Trace document id; documents are found by
  invoice number or external document reference, and one invoice number can match several
  documents (for example after a resend).
- SDK handling: `tracking.search` accepts exactly one of the three keys and returns every match in
  server order; callers pick the document.
- tests: test/integration/tracking.test.ts
- check: none

## D-TT-RESEND-NEW-DOCUMENT

- documented: a document has a status.
- observed: resending an invoice creates a new document with the same invoice number; a search
  then returns the old document (for example rejected) and the new one (for example delivered),
  each with its own `lastChange`. The answer has so far listed the latest document last, but the
  order is not documented.
- SDK handling: `latestDocument` returns the document with the latest `lastChange`, the later one in
  server order on equal times, and the last one in server order when any `lastChange` is missing
  or unreadable.
- tests: test/unit/tracking-map.test.ts
- check: none

## D-OMNI-AGREEMENT-DEFAULT-CHANNEL

- documented: `channelPriority` lists the channels to try, in order.
- observed: dry-run validation refuses a channel the agreement does not allow, and the first entry
  must be the agreement's default channel (a list that starts with another allowed channel is
  refused). The channel list and the rules endpoint show a wider catalogue than one agreement allows
  (see D-OMNI-CHANNELS-SCOPE).
- SDK handling: none yet; the guide says to read the agreement's channels and to start
  `channelPriority` with its default channel. The dry run reports a wrong order.
- tests: none
- check: none

## D-RULES-ACCOUNT-IBAN-DIGITS

- documented: the account scheme id allows `IBAN`, `BBAN` and `Domestic account`.
- observed: `payeeFinancialAccount.id.value` must be digits only, so an IBAN with letters is refused
  whatever the scheme id.
- SDK handling: the rule-tree helper applies the rule as published; send account numbers digits
  only (`digitsOnly`), with scheme `BBAN` for an account number.
- tests: none
- check: rule-tree

## D-OMNI-NO-COUNTRY-VALUE-CHECK

- documented: not stated.
- observed: values are not checked against the country of the agreement: identifier schemes,
  currency, postal code width and country code of one country pass on another country's agreement.
- SDK handling: none; callers supply values that are correct for the receiving country.
- tests: none
- check: none

## D-RULES-CREDITNOTE-DUE-DATE

- documented: the payment due date is optional for a credit note (code 381).
- observed: the condition compares `invoiceContentTypeCode` with 381, which is an `invoiceTypeCode`
  value (the content type code allows 01 to 08), so the exemption cannot match.
- SDK handling: the rule-tree helper evaluates the condition as published; a credit note carries a
  due date on the channels with this rule until the vendor changes it.
- tests: none
- check: rule-tree

## D-CATALOG-NO-MATCH-200

- documented: not stated for the catalog route selector when no route matches.
- observed: a search that matches nothing answers 200 with a null preferred route and an empty
  routes list; an identifier that does not exist is not an error.
- SDK handling: the schema turns the null preferred route into an absent property and defaults
  `routes` to an empty list, so "nothing matched" is a result, not an error.
- tests: test/unit/catalog-schema.test.ts
- check: mapping

## D-CATALOG-ERROR-FIELD

- documented: the answer schema has no `error` field.
- observed: the answer carries an `error` field, null in every answer seen so far. The meaning of a
  non-null value is unverified.
- SDK handling: keeps `error` as received and does not interpret it.
- tests: test/unit/catalog-schema.test.ts
- check: mapping

## D-CATALOG-ERROR-SHAPE

- documented: not stated for catalog faults.
- observed: a 400 carries a composite fault holding a fault list without parameter values (no
  field names, no document), plus a top-level message.
- SDK handling: a 400 on a catalog operation is `bad_request`, not `validation_failed`; vendor
  text stays in the non-enumerable raw body.
- tests: test/unit/errors.catalog.test.ts
- check: mapping

## D-CATALOG-ICD-CODE

- documented: the scheme code is an ICD code; no format is stated.
- observed: a code that is not four digits is refused with 400 and a message saying the ICD code is
  not valid; unknown four-digit codes are refused the same way, known ones are accepted.
- SDK handling: refuses a code that is not exactly four digits before sending; maps the API's
  refusal to `bad_request` with the field name `code`. Whether a four-digit code is known stays
  with the API.
- tests: test/unit/catalog-checks.test.ts, test/unit/errors.catalog.test.ts
- check: automatic

## D-CATALOG-ORDER-INVALID

- documented: `directoryOrder` takes directory names; the allowed list differs between the two
  operations.
- observed: a name outside the directory list is refused with 400 and a generic invalid-parameters
  message that names no field.
- SDK handling: refuses entries outside the SDK's directory list before sending.
- tests: test/unit/catalog-checks.test.ts
- check: automatic

## D-CATALOG-DIRECTORIES-INVALID

- documented: `directories` takes directory names.
- observed: a name outside the directory list is refused with 400 and a generic invalid-parameters
  message that names no field.
- SDK handling: refuses entries outside the SDK's directory list before sending.
- tests: test/unit/catalog-checks.test.ts
- check: automatic

## D-CATALOG-TENANT-OPTIONAL

- documented: `tenantId` is described as the sender's Kivra tenant id.
- observed: a search limited to the Kivra directory without `tenantId` or `sender` is accepted and
  answers like any other search.
- SDK handling: both are optional and passed through unchecked; the SDK sends neither unless the
  caller supplies them.
- tests: test/integration/catalog-tenant.test.ts
- check: none
