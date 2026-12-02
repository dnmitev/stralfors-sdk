# 0011. One branded error class with stable kinds
Status: Accepted   Date: 2026-12-02

Context: A process may load both the ESM and CommonJS builds, so `instanceof` is unreliable
(ADR 0003). Errors end up in logs; vendor error text embeds identity values (constitution III).

Decision: One `StralforsError` class per build with `kind`, `status?`, `traceId?`,
`operation`, `retryable`, kind-specific details, and `outcome` on send errors. It is branded
with `Symbol.for('stralfors-sdk.error')`; `isStralforsError()` checks the brand. Messages are
fixed templates. Raw vendor payloads are non-enumerable; `toJSON` and `util.inspect` emit safe
fields only. Kinds are public contract: adding is minor, renaming or removing is major.

Consequences: Consumers branch on `kind`. Canary tests prove spread, `JSON.stringify` and
`util.inspect` leak no planted identity values.

Alternatives: Subclass per kind with `instanceof`: breaks across builds. Plain objects: no stack.

Links: research R9; constitution II, III, VI; contracts/errors.md; diagrams/architecture.md.
