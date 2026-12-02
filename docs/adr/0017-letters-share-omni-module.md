# 0017. Letters share the Omni module with invoices
Status: Accepted   Date: 2026-12-02

Context: The letters endpoints mirror the invoice endpoints, with layouts instead of templates.

Decision: One Omni module parameterised by document type (`invoices` | `letters`), exposed as
`OmniDocumentApi<D, T>` with letter-specific request and response types. Letter behaviour is
assumed equal to invoices until the live check confirms it; such drift entries are marked
"invoice-observed".

Consequences: No duplicated transport or mapping code. Letter-only differences found later need
type-specific branches.

Alternatives: Separate modules: duplicate code.

Links: research R14; contracts/public-api.md; `src/omni/documents.ts` (planned).
