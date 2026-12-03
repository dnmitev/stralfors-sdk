# 0009. Explicit per-call options for cancellation and limits
Status: Accepted   Date: 2026-12-02

Context: Every request must accept an `AbortSignal`, and cancelling a create request must never
leave its state unclear (constitution Security; FR-009, FR-026).

Decision: Every operation takes `{ signal?, timeoutMs?, maxBodyBytes? }`. Shared work such as the
token fetch runs detached; each waiter races it against its own signal. Send records whether the
request body was handed to the socket: abort before that is `cancelled` with outcome
`not_sent`, after it `cancelled` with outcome `unknown`.

Consequences: No hidden state; callers see exactly which signal applies.

Alternatives: An async-local signal scope: implicit and surprising in a library.

Implemented (phase 02): `src/transport/request.ts`. One timeout signal covers the token wait and
the exchange. Bad per-call `timeoutMs` or `maxBodyBytes` is `config` naming the call's operation.
Send outcomes arrive with the send operation; body serialisation happens first (ADR 0025).

Links: research R5; FR-009, FR-026; ADR 0012; commits a3510f6, 2cbf3b8.
