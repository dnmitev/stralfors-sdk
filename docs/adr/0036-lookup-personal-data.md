# 0036. Lookup candidates stay in request bodies and out of errors
Status: Accepted   Date: 2026-12-03

Context: Lookup candidates are personal data: identity numbers, phone numbers and e-mail
addresses (FR-020, constitution I and III). URLs end up in proxy and server logs. Binding errors on
a start can use a candidate value as the field name. The result id is placed in a read URL.

Decision: Candidates and recipient data travel only in POST bodies. A read takes only the result
id, and the id must be a UUID in any letter case; anything else fails locally with
`request_invalid` naming `correlationId` and never reaches a URL (D-LOOKUP-ID-FORMAT). The start
answer's id is checked against the same pattern, so a bad id fails as `schema` at once. On a start
`bad_request`, `fields` keeps only the known top-level names (`channels`, `candidates`,
`subCustomers`), each once; everything else is dropped. Local check errors name top-level fields
only (FR-018). Events carry no path, body or fields (ADR 0019).

Consequences: No candidate value can appear in a URL, an error field list or an event. Callers lose
the exact index of a bad candidate in a server error. A new top-level request field must be added to
the keep-list to show up in `fields`.

Alternatives: Redact values by pattern: cannot know every personal-data format. Drop `fields`
entirely on lookup errors: loses the useful top-level hint.

Links: FR-018, FR-020; drift D-LOOKUP-ID-FORMAT; ADR 0011, 0019, 0030; `src/lookup/api.ts`,
`src/lookup/checks.ts`, `src/schemas/lookup.ts`; diagrams/lookup-lifecycle.md;
commits bcfa426, 0b4c89e, 063fee4.
