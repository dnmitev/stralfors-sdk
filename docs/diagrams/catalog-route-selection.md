# Catalog route selection

Status: **implemented** (spec 003).

Shows: how a catalog query becomes a route selection or a typed error, including the empty
no-match result.

Covers: FR-044, FR-047, FR-049, FR-050, SC-013; ADR 0046; drift D-CATALOG-NO-MATCH-200,
D-CATALOG-ERROR-FIELD, D-CATALOG-ERROR-SHAPE, D-CATALOG-ICD-CODE.

Drawn from: `src/catalog/checks.ts`, `src/catalog/api.ts`, `src/errors/map.ts`.

```mermaid
flowchart TD
  q([query: organisation number or address, code, directories]) --> c{"local checks"}
  c -- "fails (no request sent)" --> inv[request_invalid<br/>field names only]
  c -- passes --> r["GET with query parameters"]
  r --> a{"answer"}
  a -- "200" --> sel["selection:<br/>preferredRoute, routes, error as received"]
  sel --> m{"routes empty?"}
  m -- yes --> nm["no match: a result, not an error"]
  m -- no --> found[routes to choose from]
  a -- "400" --> br["bad_request<br/>fields: ['code'] or empty"]
  a -- "403" --> fb[forbidden]
  a -- "other" --> oth[existing error kinds]
```

Identifiers (organisation number, address, sender, tenant) never appear in errors, events or
`inspect` output; canaries test this (ADR 0046).
