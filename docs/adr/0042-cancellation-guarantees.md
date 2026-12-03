# 0042. Cancellation guarantees for every async operation
Status: Accepted   Date: 2026-12-03

Context: ADR 0009 chose explicit per-call signals. Phase 09 (US7) pinned what a caller can rely
on when it aborts: Story 7 #1–#3, FR-026, FR-009 (send outcome), SC-005 (settle within 100 ms).
The audit found one gap (audits/phase-09.md): with a cached token, a send whose signal was already
aborted reported outcome `unknown` although no request left.

Decision: Every async public operation takes `signal` (all Omni, lookup and tracking operations,
`scopes`, `helpers.waitForLookup`). Guarantees:
- An abort settles the call with `cancelled` within 100 ms and closes its socket.
- A pre-aborted call starts no token fetch and no API request.
- A waiter's abort rejects only that waiter. The shared token fetch keeps running for the others.
- Send: abort before the body may have left is `not_sent`; after that point it is `unknown`. The
  transport checks the signal once more after the token step and before it marks the body as
  sent, because a cached token resolves even for an aborted signal.
- `cancelled` errors from operations other than send carry no `outcome`.
- `setCredentials` (synchronous) and `close` (takes no options) are not cancellable by design.

Consequences: Callers can abort any call without leaking a socket or a token fetch, and a send
never reports `unknown` when nothing could have left. The 100 ms bound is measured with real
sockets; if it flakes under CI load, run that file without file parallelism, never add retries.

Alternatives: Mark the body as sent when the token step ends, without the extra check: misreports
a pre-aborted send as `unknown` (the audit finding). Make `close` cancellable: it only drains the
pool, so a signal adds API surface without a use.

Links: Story 7, FR-009, FR-026, SC-005; contracts/errors.md (Send outcome); ADR 0008, 0009, 0012;
diagrams/send-sequence.md, diagrams/token-lifecycle.md; `src/transport/request.ts`,
`src/transport/token.ts`, `test/integration/cancel.test.ts`; audits/phase-09.md; commits a2ede98,
9e06e8c, e528005.
