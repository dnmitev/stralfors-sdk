# 0025. Serialise the request body before fetching a token
Status: Accepted   Date: 2026-12-02

Context: A body that cannot be turned into JSON (a `BigInt`, a cycle) used to fail inside the
request loop and surface as retryable `upstream`. For send that invites a resend of a body that
never left (FR-009, FR-025). Found by the phase-02 audit.

Decision: The transport serialises the body first, before the token request and before any
socket work. A failure is `request_invalid` with empty `fields`; on a send operation it also
carries outcome `not_sent`. Any other non-SDK exception that still escapes the pipeline is
wrapped as `upstream`.

Consequences: A local mistake is never retryable and costs no network call, not even a token
fetch. The token is never requested for a call that cannot be sent.

Alternatives: Rethrow the native `TypeError`: breaks "every failure is a `StralforsError`".
Serialise inside the loop: repeats work on the 401 replay and mixes local and remote failures.

Phase 05: the walkers that run before the transport (date check in `src/omni/checks.ts`,
attachment digests in `src/omni/attachments.ts`) track their ancestors and skip a cycle instead
of overflowing the stack. A self-referential body therefore reaches serialisation and fails here
as `request_invalid` (send: `not_sent`, no request). Shared, non-cyclic objects are still walked.

Links: FR-009, FR-025; contracts/errors.md (Send outcome); audits/phase-02.md; `src/transport/request.ts`;
diagrams/error-kinds.md; commits 2cbf3b8, e5b49a5.
