# 0026. 401 replay keyed by method and operation, failing closed
Status: Accepted   Date: 2026-12-02

Context: A 401 can mean the cached token was revoked early. Replaying once with a fresh token
hides that, but replaying a create request could duplicate it (FR-002, ADR 0012). The contract
lists which calls may be replayed.

Decision: A call is replayed at most once after a 401 if its method is GET or its operation name
is on an explicit allow-list (invoice and letter validate, lookup start, extended lookup start).
Everything else, send included, fails closed: no replay, kind `auth`. Only the token that got the
401 is evicted, so a late 401 never drops its replacement. The event reports `retried: true`.

Consequences: A new write operation is not replayed until someone adds it to the list on purpose.
The list and the contract table must change together.

Alternatives: Replay by method (all GET and PUT): PUT and POST here include creates. A per-call
flag set by each module: spreads a safety rule over many files.

Links: FR-002; contracts/public-api.md (401 replay); ADR 0008, 0012; `src/transport/request.ts`;
diagrams/token-lifecycle.md; commit a3510f6.
