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

Implemented (phase 02): `src/errors/error.ts`. One table fixes message and `retryable` per kind.
The brand sits on the prototype; `name` is `StralforsError`. Raw fields (`faults`, `errors`,
`detail`, `actionId`, `rawBody`) are defined non-enumerable; unset safe fields stay absent from
`Object.keys`. `toJSON` and `inspect.custom` emit the safe-field list only.

Amendment (phase 11, T125): an unlisted 4xx status maps to `bad_request`, which is not
retryable, with `fields: []` when the body names no fields. 408, 5xx and all other statuses stay
`upstream`. Before, any unlisted 4xx was `upstream` (retryable), which told `send` callers to
resend and contradicted FR-025. `too_large` was rejected for this: it means the response was too
big. Ruling R2 in audits/phase-11.md; commit 5b0a8b0.

Links: research R9; constitution II, III, VI; contracts/errors.md; diagrams/architecture.md; diagrams/error-kinds.md; commits a3510f6, 2cbf3b8.
