# Phase 10 audit — PENDING (full audit not yet run; this file holds dispute rulings only)

## Disputes

### D-01 party wrapper (T113a) — AGREE

Evidence (gitignored specs-vendor/apiomni__production_.json and specs-vendor/apiomni.json, components.schemas, read with python3 -I):
- Invoice.accountingSupplierParty, accountingCustomerParty, taxRepresentativeParty -> PartyItem = {party: Party}.
- Invoice.buyerCustomerParty -> BuyerCustomerParty = {party: Party}.
- Invoice.sellerSupplierParty -> SellerSupplierParty = {party: Party, accountingContact: Contact}; accountingContact sits beside `party`, not inside it.
- Invoice.payeeParty -> PayeeParty: flat (partyIdentification, partyName[], postalAddress, partyTaxScheme, partyLegalEntity, contact).
- Letter.receiverParty -> ReceiverParty = {party: Party}; Letter.senderParty -> SenderParty = {party: Party}.
- src/types/omni.ts:423-428,448-449 type all of these as flat Party (sellerSupplierParty as `Party & {accountingContact}`). A send built from SDK types has the wrong shape: an FR-036 defect.

Ruling: the test-writer may change existing expectations in test/types/document.test-d.ts and test/helpers/fixtures/accepted-documents.ts (and any other test that types or builds these parties) to the wrapped shape, under T113a. Conditions:
- shape-only changes: wrap the same fields in `party`; no removed or loosened assertions, no `any` or casts added, same fixture values;
- add a type pin that the flat form of a wrapped party is rejected (`@ts-expect-error`), plus one that `payeeParty` stays flat and `accountingContact` sits beside `party`;
- the vendor-only optional fields (apiInfo description/contact/documentation, template `type.value`, plain lookup start `subCustomers`, read `subCustomerId`) are additions only: new pins, no existing assertion changed;
- test/unit/local-check-audit.test.ts and test/unit/local-check-details.test.ts use synthetic rule trees whose paths (`Document.Invoice.AccountingCustomerParty.*`) match their own flat payloads; they test path walking, not the document type. Leave them unchanged under T113a.

Follow-up (not blocking T113a): confirm whether live rule-tree paths include a `Party` segment (`...AccountingCustomerParty.Party.EndpointId`) or skip it. If they skip it, localCheck on a correctly wrapped document misses findings; then it needs its own task with a test pinning the mapping. owner: test-writer (pin) then implementer.
