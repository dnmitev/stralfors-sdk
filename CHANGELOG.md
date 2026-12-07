# Changelog

## 0.3.0

### Minor Changes

- 9051123: Add EDI Catalog Search: `client.catalog.routeForOrganization` and `routeForAddress`, closed value lists with explanations, and the `routeReachability` helper

## 0.2.0

### Minor Changes

- 2fb88ca: Add `INVOICE_TYPE_CODE_INFO` and `PAYMENT_MEANS_CODE_INFO` with the UNCL1001 and UNCL4461 name and description of each code, and export the `InvoiceTypeCode` and `PaymentMeansCode` types.
- 2fb88ca: **Breaking:** an HTTP 4xx status that has no dedicated error kind (for example 405, 413, 415, 418 or 422) now raises a non-retryable `bad_request` error with `fields: []` when the body lists none. It used to raise a retryable `upstream` error. 408, 5xx and other statuses stay `upstream`.
  
  - Add the `latestDocument` helper, which picks the most recently changed document from a tracking search (for example after a resend), and type the `lastChange`, `fileId`, `documentKeyId`, `deliveryTime` and `pages` tracking fields.
  - The tracking outcome helper keeps a channel status as received only when it is a single word of letters (1–64); any other status becomes `other`.
  - Response schemas are derived from the public types, and the nested tracking history answer is now shape-checked; a malformed answer raises a `schema` error.
  - The `token_format` error kind is documented as reserved.

## 0.1.1

### Patch Changes

- 394d7b8: Name the vendor correctly as PostNord Strålfors in the package description and README. Package and
  code names keep the ASCII spelling `stralfors`.

## 0.1.0

### Minor Changes

- e8b85b3: First release: typed client for API Omni (invoices and letters: channels, templates and layouts,
  rules, example, validate as a dry run, send with outcome and attachment digests), Channel Lookup
  (plain and extended) and Track & Trace (search and history). One `StralforsError` with stable
  kinds, mTLS and shared token cache, per-call cancellation and limits, and an `onEvent` hook.
  Optional helpers in `@dnmitev/stralfors-sdk/helpers`: offline rule check, lookup and tracking
  mapping, lookup polling and formatting. README and guides for sending, validation, lookup,
  tracking, and logging and tracing.

### Patch Changes

- 13fee56: Fixes found by a live check against the TEST environment: `example()` now returns the full send
  request (`{ actionId, consignmentId, document }`) the server answers with; letters send
  `layoutStandardId` instead of `templateStandardId` on rules and examples; `schema` errors keep the
  raw response body as a non-enumerable `rawBody`.

All notable changes to `@dnmitev/stralfors-sdk` are recorded here by Changesets.
