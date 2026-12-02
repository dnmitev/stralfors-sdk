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

Links: research R19; FR-042; contracts/public-api.md (`pdfAttachment`).
