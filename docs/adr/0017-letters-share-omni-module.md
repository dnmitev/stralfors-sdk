# 0017. Letters share the Omni module with invoices
Status: Accepted   Date: 2026-12-02

Context: The letters endpoints mirror the invoice endpoints, with layouts instead of templates.

Decision: One Omni module parameterised by document type (`invoices` | `letters`), exposed as
`OmniDocumentApi<D, T>` with letter-specific request and response types. Letter behaviour is
assumed equal to invoices until the live check confirms it; such drift entries are marked
"invoice-observed".

Implemented in phase 03. Letters read layouts where invoices read templates; both are exposed as
`templates()` and parsed with the same schema. `LetterLayout` is an alias of `InvoiceTemplate`
until the live check reads a real layout; if it differs, the alias becomes its own type.

Consequences: No duplicated transport or mapping code. Letter-only differences found later need
type-specific branches.

Alternatives: Separate modules: duplicate code.

Links: research R14; contracts/public-api.md; `src/omni/documents.ts`, `src/types/omni.ts`; ADR 0029.
