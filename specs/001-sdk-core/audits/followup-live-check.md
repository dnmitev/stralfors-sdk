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
