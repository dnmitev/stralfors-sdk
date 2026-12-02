# 0006. Classify connection resets by first successful response
Status: Accepted   Date: 2026-12-02

Context: With TLS 1.3 the client finishes its side of the handshake before the server checks the
client certificate. A rejected certificate therefore shows up as a connection reset, not a TLS
error. Resets also happen in normal keep-alive races. Drift entry D-TLS-RESET.

Decision: A reset (`ECONNRESET`, `UND_ERR_SOCKET`) is kind `tls` until the client has received
one successful response, and kind `upstream` (retryable) after that. Real TLS and certificate
error codes are always `tls`.

Consequences: A bad certificate is reported as `tls` on first use. A certificate revoked while the
client is running is reported as `upstream` until the pool reconnects.

Alternatives: Always `tls`: misreports keep-alive races. Never `tls`: hides bad certificates.

Implemented (phase 02): `src/transport/agent.ts`. "Proven" is tracked per agent in a `WeakSet`;
`EPIPE` counts as a reset. The error code is read from the error or up to five `cause` levels.
Known limit: a genuine network reset on the very first request is reported as `tls`.

Links: research R2; contracts/errors.md; drift D-TLS-RESET; diagrams/error-kinds.md; commits a3510f6, 2cbf3b8.
