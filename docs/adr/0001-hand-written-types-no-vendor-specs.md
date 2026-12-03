# 0001. Hand-written public types; vendor specs never committed
Status: Accepted   Date: 2026-12-02

Context: The vendor OpenAPI specifications are licensed as proprietary. The repository is public
(constitution I). Generated types would carry spec content into the package.

Decision: All public types are written by hand in `src/types/`. Specs may be fetched from the
public developer portal into the gitignored `specs-vendor/` directory, and only for the local or
nightly contract drift check (ADR 0021). They are never used for code generation.

Consequences: Types stay publishable and can model observed behaviour, not only documented
behaviour. Vendor changes are not picked up automatically; the drift check reports them.

Alternatives: Generate types from specs: commits proprietary content. Commit specs as fixtures:
same problem.

Amendment (phase 04): The full v2 invoice and letter document types are hand-written from
public field names only; no vendor descriptions or examples are copied. Invoices and letters
share one `DocumentHeader` type, a superset of both header shapes; the channel metadata and
template keys each type accepts are named in doc comments, not enforced. FR-036; `src/types/omni.ts`.

Amendment (phase 10): The contract drift check (ADR 0021) found that hand-written types can miss
structure, not only fields: UBL parties were typed flat, but the API wraps them as
`{ party: Party }` (`payeeParty` stays flat; `accountingContact` sits beside `party`). The types
now carry the wrapper, and type tests reject the flat form. Rule-tree paths keep the wrapper as a
`Party` segment, so the local check needed no change (D-RULES-PARTY-SEGMENT). Lesson: hand-written
types rely on the drift check for shape, so it compares nested paths, not top-level names.
Audit phase-10 D-01; commits 63ad456, 1b3e773, be9157f, 6941e75, ad4365c.

Links: constitution I; research R8, R18; plan Project Structure.
