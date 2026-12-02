# 0029. Client shape: one object per credential set, terminal close
Status: Accepted   Date: 2026-12-02

Context: Consumers need one entry point that owns the connection pool and token cache
(FR-001, FR-003), lets certificates be replaced without a restart (FR-004) and groups operations
by API (FR-005). The phase-03 audit accepted this shape.

Decision: `createClient(options)` returns a plain object, not a class. Operations hang off API
groups: `client.omni.{apiInfo, invoices, letters}`; Channel Lookup and Track & Trace follow the
same pattern. `scopes()` returns the scopes of the current token and fetches one when none is
cached. `setCredentials()` opens a new pool; each pool counts its in-flight calls, and a replaced
pool closes when its last call settles. Calls already running finish on the old credentials.
`close()` is idempotent and terminal: later calls and `setCredentials()` reject with kind
`config` and field `client`.

Consequences: No hidden state beyond the current pool and a closing flag. No reopen after
`close()`; create a new client instead.

Alternatives: Class with methods: no benefit, harder to keep `this` safe when methods are
destructured. Reopen after close: unclear ownership of the pool.

Links: FR-001, FR-003, FR-004, FR-005; contracts/public-api.md; ADR 0005, 0007, 0008, 0017,
0018; `src/client.ts`; docs/diagrams/architecture.md.
