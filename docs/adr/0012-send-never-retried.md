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

Links: constitution Security; FR-002; contracts/errors.md (Send outcome), contracts/public-api.md
(401 replay); diagrams/send-sequence.md.
