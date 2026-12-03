---
'@dnmitev/stralfors-sdk': minor
---

**Breaking:** an HTTP 4xx status that has no dedicated error kind (for example 405, 413, 415, 418 or 422) now raises a non-retryable `bad_request` error with `fields: []` when the body lists none. It used to raise a retryable `upstream` error. 408, 5xx and other statuses stay `upstream`.

- Add the `latestDocument` helper, which picks the most recently changed document from a tracking search (for example after a resend), and type the `lastChange`, `fileId`, `documentKeyId`, `deliveryTime` and `pages` tracking fields.
- The tracking outcome helper keeps a channel status as received only when it is a single word of letters (1–64); any other status becomes `other`.
- Response schemas are derived from the public types, and the nested tracking history answer is now shape-checked; a malformed answer raises a `schema` error.
- The `token_format` error kind is documented as reserved.
