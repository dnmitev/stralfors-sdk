# 0030. Automatic request checks before validate and send
Status: Accepted   Date: 2026-12-02

Context: Some malformed requests are refused late, or with vague faults (FR-008, D-OMNI-TIMESTAMP).
These rules are certain and do not depend on channel or agreement. ADR 0013 keeps uncertain rule
checks out of the request path; these are not uncertain. Errors must not echo payload values
(constitution I).

Decision: `validate` and `send` run one fixed check before any network call
(`src/omni/checks.ts`). Scope: agreement id is a UUID; consignment id is 10 to 50 characters; the
document has a header and its body part (`invoice` or `letter`); a present header `timeStamp` is
`YYYY-MM-DDTHH:mm:ssZ`; every body field typed `IsoDate` is `YYYY-MM-DD`. Date fields are found by
key name from a fixed list that matches the `IsoDate` fields in `src/types/omni.ts`. All failures
are collected into one `request_invalid` error. Its `fields` lists field paths only, never values.

Consequences: Callers fix every format error in one round. No token or network cost for a request
that cannot pass. The date key list must follow the types; a new `IsoDate` field needs a new key.
Channel-dependent rules stay with the opt-in local check (ADR 0013) and the server.

Alternatives: Fail on first error: more round trips. Run the full rule-tree check automatically:
can falsely reject (ADR 0013). Validate the body with a full schema: duplicates the server and
rejects fields the SDK does not know.

Links: FR-008; contracts/errors.md (`request_invalid`); drift D-OMNI-TIMESTAMP; ADR 0013;
diagrams/error-kinds.md; commit 00ec5d0.
