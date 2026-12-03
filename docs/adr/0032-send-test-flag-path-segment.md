# 0032. Send test flag is a strict path segment, never a dry run
Status: Accepted   Date: 2026-12-02

Context: The send path takes a `true`/`false` test segment. On PROD a test-flag send is still
processed and can reach a real recipient (D-OMNI-PROD-TEST-FLAG-REAL). Only validate is a dry
run (ADR 0031). A loose flag such as the string `'true'` could silently become a real send.

Decision: `send(req, { test })` accepts only a boolean. Any other value is `config` with
`field: 'test'` and outcome `not_sent`, before any network call. `test: true` maps to the `true`
path segment and nothing else; omitted or `false` maps to `false`. The SDK never treats a
test-flag send as safe: no PROD guard, no relaxed checks, same outcome model (ADR 0012).
Test-flag sends also hold the consignment id (D-OMNI-DUPLICATE-WINDOW).

Consequences: The flag cannot be mistyped into a real send. Callers who want a check on PROD
use `validate`. The guide must not describe `test: true` as a dry run.

Alternatives: Query parameter as on validate: not what the send path takes. Refuse `test: true`
on PROD: hides an API feature some callers may rely on. Coerce truthy values: unsafe.

Links: FR-009; drift D-OMNI-PROD-TEST-FLAG-REAL, D-OMNI-DUPLICATE-WINDOW; ADR 0012, 0031;
`src/omni/documents.ts`; diagrams/send-sequence.md; commit 546dfc9.
