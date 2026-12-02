# 0008. Shared token cache with a single in-flight fetch
Status: Accepted   Date: 2026-12-02

Context: Every API call needs an OIDC client-credentials token. Many concurrent calls must not
each fetch one (SC-006: one token request for 100 concurrent calls; FR-002, FR-003). Observed token
endpoint behaviour is recorded as drift D-TOKEN-*.

Decision: HTTP Basic client credentials with `grant_type=client_credentials` to `/v1/oidc/token`
on the environment host. One cache per client and one shared in-flight fetch, detached from any
single caller's abort signal. Refresh margin `min(60 s, lifetime/2)`. Only the token that got a
401 is evicted. Claims are parsed best-effort; opaque tokens are allowed. Token endpoint refusals
are kind `auth`.

Consequences: Low load on the token endpoint; one caller's abort never fails the others. Send is
never replayed after a 401 (ADR 0012).

Alternatives: Fetch per call: slow and hammers the endpoint.

Links: research R4; FR-002, FR-003, SC-006; contracts/public-api.md (401 replay table).
