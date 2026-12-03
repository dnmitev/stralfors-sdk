# Post-merge follow-up from live check

## Disputes

### D1: letters query param `layoutStandardId` vs `templateStandardId` — AGREE (with conditions)

Evidence (public v2 contract, read locally, not committed): `GET .../v2/letters/rules` and `GET .../v2/letters/document`
take query `layoutStandardId`; `.../v2/invoices/rules` and `.../v2/invoices/document` take `templateStandardId` (v1 same).
Rules response body (ChannelRuleDto) unchanged. Existing assertions pin a wrong query name for letters; bd968bc pins the right one.

Ruling: test-writer narrows to invoices only:
- test/integration/rules.test.ts:51 (default -> `templateStandardId=0`) and :58 (explicit -> `templateStandardId=2`):
  narrow those two `it`s only; other tests in the `describe.each(TYPES)` block stay on both types.
- test/integration/omni-reads.test.ts:200 (`it.each(TYPES)` example query; brief cited :185): narrow to invoices.

Conditions (no weakened assertions):
- letters rules tests in bd968bc also assert `channel=Kivra` (lost from :51 for letters).
- letters example test in bd968bc also sends `defaultChannel: 'Print'` and expects it in the exact query object (lost from :200 for letters).
- invoices tests keep exact-equality assertions; add `has('layoutStandardId') === false` optional, not required.
owner: test-writer.

### D2: `example()` returns the send request, not a bare document — AGREE (with conditions)

Evidence: maintainer's live:check on TEST (key names only): `GET .../v2/invoices/document` 200 top-level keys
`actionId, consignmentId, document{documentHeader, invoice}`; letters `... document{documentHeader, letter}`.
Public contract types the 200 as `string`, so live evidence is the only shape source. phase-03.md risk realised
(loud `schema`, not silent). Existing tests pin a shape the API never sends.

Ruling: `example()` returns `Promise<SendRequest<D>>` as received; double-encoded string unwrapped as today.
Schema checks `document` is an object with `documentHeader` + body part (`invoice` | `letter`); `actionId`
and `consignmentId` are kept as received and not format-checked (placeholders, D-OMNI-EXAMPLE-PLACEHOLDERS).

Tests to change (test-writer, shape only):
- test/integration/omni-reads.test.ts:41 `exampleOf`: wrap as `{ actionId, consignmentId, document: {documentHeader, [body]} }`
  with synthetic placeholder values. Covers :121, :129 (exact `toEqual` kept), :190-197, :203, :210 (bodies only).
- test/integration/omni-reads.test.ts:158-159 malformed cases: serve wrapped bodies missing the body part
  (`document: {documentHeader: {}}`) and with the wrong part for letters (`document: {documentHeader: {}, invoice: {}}`).
- Add to that table: a bare-document answer (`{documentHeader: {}, invoice: {}}`) for invoices.example -> `schema`.
- Add to test/types/standard-id.test-d.ts (or omni-reads type test): `example` returns
  `Promise<SendRequest<InvoiceDocument>>` / `Promise<SendRequest<LetterDocument>>` via `toEqualTypeOf`.
- Unchanged: :170-180 rawBody test (`{invoice:{...}}` still wrong shape), test/integration/cancel.test.ts:57-58
  (no body asserted), test/types/standard-id.test-d.ts existing lines (`not.toBeAny`).

Conditions: no assertion loosened (`toEqual` stays exact); test commit before impl commit.
Implementer: src/schemas/omni.ts:21-22, src/omni/documents.ts:33-34 (type + JSDoc), docs/drift.md:119-123
(D-OMNI-EXAMPLE-PLACEHOLDERS: answer is a full send request with a placeholder agreement id; never send as-is).
Spec Story 1 #6 wording ("same object") still holds; no spec change.
owner: test-writer, then implementer.

### D2a: existing example type test — CHANGE (shape-only), not remove

test/types/omni-reads.test-d.ts:70-71 pins `InvoiceDocument` / `LetterDocument`; D2 missed it. Change both to
`SendRequest<InvoiceDocument>` / `SendRequest<LetterDocument>` (keep `returns.resolves.toEqualTypeOf`), import
`SendRequest`, retitle to "resolves to the send request of its document type". Keep :72 (channels parameter) as is,
so the test is not removed. Drop the duplicate added in 256c20b (test/types/standard-id.test-d.ts "FR-005: example
resolves to the full send request …") and its now-unused imports; FR-005 return types live in omni-reads.test-d.ts.
owner: test-writer.
