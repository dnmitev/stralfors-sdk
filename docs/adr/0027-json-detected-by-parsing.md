# 0027. Detect JSON by parsing the body, not by content type
Status: Accepted   Date: 2026-12-02

Context: The gateway and the API do not label bodies reliably. An unrouted path answers 404 with
plain text (D-ROUTE-404). Some 200 bodies are a JSON string that encodes the object
(D-OMNI-DOUBLE-ENCODED). Error mapping must never throw.

Decision: Every body is read as text and passed to `JSON.parse`; the `content-type` header is
ignored. On errors, a body that does not parse counts as non-JSON (404 then means
`route_not_found`). On success, a JSON string that itself parses to an object or array is
unwrapped once; a non-JSON 2xx body is kept as text; an empty body is `undefined`. The response
schema runs after that.

Consequences: Mislabelled bodies map correctly. Mapping never throws on any input. Cost: one extra
parse attempt on string bodies.

Alternatives: Trust `content-type`: wrong for the observed gateway and double-encoded answers.

Links: FR-010, FR-027; drift D-ROUTE-404, D-OMNI-DOUBLE-ENCODED; `src/errors/map.ts`,
`src/transport/request.ts`; diagrams/error-kinds.md; commit a3510f6.
