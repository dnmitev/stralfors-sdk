# Changelog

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
