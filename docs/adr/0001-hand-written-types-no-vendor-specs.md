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

Links: constitution I; research R8, R18; plan Project Structure.
