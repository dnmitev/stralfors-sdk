# 0043. API reference: every export documented, vendor document fields exempt
Status: Accepted   Date: 2026-12-03

Context: FR-030 and SC-011 require TSDoc on every public operation and a reference that cannot
drift (ADR 0020). The hand-written document types (ADR 0001) have hundreds of vendor field
properties. TypeDoc's `notDocumented` check with the `Property` kind enabled flagged 532 of them,
most of them plain vendor field names. Audit phase-10 judged the exemption acceptable for vendor
fields but not for fields the SDK owns (finding 3).

Decision: `typedoc.json` requires TSDoc for every export kind except `Property` (enums, variables,
functions, classes, interfaces, type aliases, methods, call signatures, accessors), with
`treatWarningsAsErrors`. `npm run docs:check` runs it after compiling every `ts` block in README and
guides against the built declarations (`scripts/check-doc-examples.ts`). Fields the SDK owns (error
fields, options, results) are still documented, as named interface members TypeDoc reads.

Consequences: The gate stays green without restating vendor field names as comments. A new
SDK-owned property without TSDoc is not caught by the tool; review and the auditor catch it. Vendor
field meaning stays in the vendor docs, which we may not copy.

Alternatives: Enable `Property` for all files: 500+ comments that only repeat field names, or copy
vendor descriptions (constitution I). Enable it only for non-vendor files: TypeDoc has no per-file
kind setting; would need a second config or a custom plugin.

Links: FR-030, SC-011; research R17; ADR 0001, 0020; audits/phase-10.md (finding 3, judged
items); `typedoc.json`, `scripts/check-doc-examples.ts`; commits 0e29be1, e8b85b3, ad4365c.
