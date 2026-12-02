# 0012. Send is never retried and reports its outcome
Status: Accepted   Date: 2026-12-02

Context: Sending creates a document. A blind retry can send it twice. A failed call may or may not
have reached the server (constitution Security).

Decision: Send is never retried, not even after a 401. Every send error carries `outcome`:
`not_sent` (local check failed, aborted before the body left, or a 4xx answer) or `unknown`
(timeout, reset, abort after the body left, 5xx). `unknown` with `retryable` means: resend with
the same consignment id; a later `conflict` means the first send was received. Other operations
are replayed once after a 401; there are no other automatic retries.

Consequences: Callers own retry policy and get enough facts to make it safe.

Alternatives: Automatic send retry: duplicate documents. Treat unknown as failed: same risk.

Implemented (phase 05): `src/omni/documents.ts`, `src/transport/request.ts`. The transport marks
the body as possibly sent once the token step succeeds, just before the request is handed to
undici. A failure before that mark (local check, size limit, serialisation, token fetch, abort or
timeout while waiting for the token) is `not_sent`. After it, a 4xx answer is `not_sent` and
anything else is `unknown`. Only 201 is a receipt (D-OMNI-SEND-NO-ID); any other 2xx is `upstream`
with outcome `unknown`, since its handling is undocumented. Send is absent from the 401 replay
table, so every failure path makes at most one API request. A connect or TLS failure after the
mark is reported `unknown` though nothing left; safe, since a resend gets `conflict` at worst
(D-OMNI-DUPLICATE-WINDOW: the pair is held 35 days on PROD, 7 on TEST; a 400 does not hold it).

Links: constitution Security; FR-002; contracts/errors.md (Send outcome), contracts/public-api.md
(401 replay); diagrams/send-sequence.md; drift D-OMNI-SEND-NO-ID, D-OMNI-DUPLICATE-WINDOW;
ADR 0032; audits/phase-05.md; commits 546dfc9, 76bd687.
