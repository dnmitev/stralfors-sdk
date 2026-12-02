# 0035. Lookup pending state is a typed result, not an error
Status: Accepted   Date: 2026-12-03

Context: A lookup result is not ready at once. The plain read answers 404 with a JSON message while
it waits (D-LOOKUP-PENDING-404); the extended read answers 400 with "invalid lookup"
(D-LOOKUP-EXTENDED-PENDING-400). An unknown id gets the same answer, so the server cannot tell the
two apart (FR-017). Callers poll, so throwing on every not-ready read would make the normal path an
error path. An unrouted path also answers 404, as plain text (D-ROUTE-404, ADR 0027).

Decision: `read` and `readExtended` resolve to `{ state: 'pending' } | { state: 'done', ... }`.
The plain read is pending on a 404 whose body parses as JSON; a non-JSON 404 stays
`route_not_found`. The extended read is pending on a 400 whose whole message, as text, JSON string
or JSON `message`, is "invalid lookup" (any case, optional period). Any other 400 or 404, such as
"invalid lookup id", is an error. The vendor message is dropped. The check lives in a generic
transport hook, `fallback(res)`, which runs on a non-2xx answer after the 401 replay and before
error mapping. It adds no retry path and does not touch send. A pending read emits an event with
status 404 or 400 and no `errorKind`, so it does not count as an error.

Consequences: Polling needs no try/catch. Pending can mean an unknown id; docs tell callers to
start a new lookup if a result stays pending. If the vendor changes either answer, reads turn into
errors, which the drift tests catch.

Alternatives: A `pending` error kind: makes the normal waiting path throw and adds a kind to the
contract. Per-operation status handling in each module: spreads transport logic. Treat any 404 or
400 as pending: hides unrouted paths and bad ids.

Links: FR-017, FR-028; drift D-LOOKUP-PENDING-404, D-LOOKUP-EXTENDED-PENDING-400, D-ROUTE-404;
ADR 0011, 0019, 0026, 0027; `src/lookup/api.ts`, `src/transport/request.ts`, `src/schemas/lookup.ts`;
diagrams/lookup-lifecycle.md; commits 782f3b6, bcfa426, 0b4c89e.
