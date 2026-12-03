---
'@dnmitev/stralfors-sdk': patch
---

Fixes found by a live check against the TEST environment: `example()` now returns the full send
request (`{ actionId, consignmentId, document }`) the server answers with; letters send
`layoutStandardId` instead of `templateStandardId` on rules and examples; `schema` errors keep the
raw response body as a non-enumerable `rawBody`.
