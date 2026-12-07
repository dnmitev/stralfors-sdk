# 0046. Catalog: no-match is a result, 400 is bad_request, identifiers travel in the query
Status: Accepted   Date: 2026-12-07

Context: The catalog operations (`catalog.*`, spec 003) are `GET` calls that answer which route can
reach a recipient. Research R4, R4b, R5: a query that matches nothing answers HTTP 200 with a null
`preferredRoute`, empty `routes` and a null `error` field the vendor spec does not declare
(drift D-CATALOG-NO-MATCH-200, D-CATALOG-ERROR-FIELD). Invalid input answers 400 with a
`compositeFault` body that has no `paramValues`, so the existing `validation_failed` kind would
mislead (D-CATALOG-ERROR-SHAPE). The API accepts query parameters only, so an organisation number
or address must be in the URL, which the Security and data handling rule forbade (FR-050,
constitution III). The phase-05 audit found a real leak: problem-details `errors` keys flowed into
enumerable `fields` (see the phase-05 audit, specs/003-edi-catalog-search/audits/phase-05.md).

Decision:
- No-match is a normal result: an empty 200 selection. `preferredRoute` null becomes an absent
  property, `routes` defaults to `[]`. Nothing is thrown.
- The `error` field is kept as received (`unknown`). A non-null value is still a result, not a
  throw, because no sample shows what it means (Principle IV).
- A catalog 400 maps to `bad_request`, scoped by the `catalog.` operation prefix in `mapHttpError`,
  so Omni, lookup and tracking mapping do not change. `fields` is only `['code']` (when the vendor
  text says the ICD code is not valid) or empty. Vendor-controlled keys and message text are never
  exposed in enumerable output; raw bodies stay non-enumerable.
- Identifiers travel in the query string, as the API requires. Constitution 1.5.2 allows this where
  the vendor offers no body alternative, on condition of redaction canaries: organisation number,
  address, sender and tenant never reach errors, events or `inspect`. The guide warns that gateways
  may log URLs.

Consequences: The main negative path is a value, not an exception. A consumer branching on
`validation_failed` for catalog calls will not see it. The `fields` rule blanks binding-error
names for catalog; an allow-list of known query parameter names can restore them if a real
problem-details body appears. Found-route shape and a non-null `error` stay unverified until a real
sample exists.

Alternatives: Throw on empty routes: turns the main negative path into an error. New `not_found`
kind or `catalog_invalid` kind: grows the public contract for no gain. Map to `validation_failed`:
wrong meaning, no document. Generalise "faults without `paramValues` are `bad_request`" to all
operations: a behaviour change outside this spec. POST or headers for identifiers: the API does not
accept them. Keep binding-error field names: leaks vendor-controlled keys.

Links: FR-044, FR-049, FR-050; research R4, R4b, R5, R13; plan Complexity Tracking; constitution
1.5.2, III, IV; ADR 0035; drift D-CATALOG-NO-MATCH-200, D-CATALOG-ERROR-FIELD,
D-CATALOG-ERROR-SHAPE; docs/diagrams/catalog-route-selection.md; commit b8c9396 (leak fix).
