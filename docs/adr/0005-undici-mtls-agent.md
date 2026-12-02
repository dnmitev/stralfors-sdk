# 0005. One undici mTLS agent per client
Status: Accepted   Date: 2026-12-02

Context: The API requires a client certificate on every connection, including the token endpoint.
Calls need timeouts, body size limits and abort support.

Decision: Each client owns one `undici` `Agent` with `connect: { cert, key, passphrase, ca? }`.
Token and API calls share it through `undici.request`. The response body size limit is enforced
while streaming. The timeout is `AbortSignal.any([callerSignal, AbortSignal.timeout(ms)])`.

Consequences: One keep-alive pool per client; per-connection TLS options; built-in abort. Swapping
certificates means building a new agent (ADR 0007).

Alternatives: Global `fetch`: still needs an undici agent for client certificates and gives less
control over body limits. `node:https`: callback API, no pooling control. Third-party HTTP
library: extra dependency (ADR 0002).

Implemented (phase 02): `src/transport/agent.ts`. An optional `ca` is added to Node's default
root certificates, never a replacement, so a private CA cannot silently drop public trust.
`rejectUnauthorized` is always true. One `exchange()` function carries every request, token
included, and throws only `StralforsError`.

Links: research R1; plan Project Structure (`src/transport/agent.ts`, `request.ts`); commits a3510f6, 2cbf3b8.
