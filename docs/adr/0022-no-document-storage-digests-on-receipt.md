# 0022. No document storage; digests on receipt
Status: Accepted   Date: 2026-12-02

Context: Applications must archive what they sent. Archiving needs storage credentials, a provider
and a retention policy for personal documents, all owned by the application. Base64 adds about a
third to request size, and the vendor size limit is undocumented (open drift entry).

Decision: The SDK never stores documents. It computes SHA-256 and decoded size for every embedded
binary object in one pass with `node:crypto`, and returns them on the send receipt, on every send
error and in send events. The PDF helper returns the same digest. Optional `maxRequestBytes`
refuses oversized bodies locally (`request_invalid`).

Consequences: The archive and the send are provably the same bytes. The sending guide shows
archiving before send.

Alternatives: Built-in object-store upload: cloud dependency, credentials, retention decided by a
library. Storage-adapter interface: abstraction with no second implementation.

Implemented (phase 05): `src/omni/attachments.ts`, `src/omni/documents.ts`,
`src/transport/request.ts`, `src/helpers/format.ts`. Digests are computed once, before any check,
so they are on the receipt, on every send error (local failures included) and on the call's
`onEvent` record, which otherwise carries no payload data (amends ADR 0019). The same object
referenced twice is digested twice. `maxRequestBytes` is off by default and applies to both send
and validate; it counts the serialised UTF-8 body, and its `fields` name the attachments by
filename and size, largest first, never their content. `pdfAttachment` returns the contract's
`EmbeddedDocumentBinaryObject` with `sha256` and `size`, equal to the receipt digest.

Links: research R19; FR-042; contracts/public-api.md (`pdfAttachment`); ADR 0019;
diagrams/send-sequence.md; commits 546dfc9, 76bd687.
