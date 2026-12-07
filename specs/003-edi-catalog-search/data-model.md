# Data Model: EDI Catalog Search

Public types live in `src/types/catalog.ts`; the response schema in `src/schemas/catalog.ts` is the
source and an equality type test ties both (Principle II).

## Value lists (`src/constants.ts`)

| Constant | Values | Notes |
|---|---|---|
| `CATALOG_DIRECTORIES` | `PEPPOL`, `NEA`, `NEMHANDEL`, `INFOLINK`, `TIEKE`, `KIVRA` | `INFOLINK` is the vendor's internal directory; type `CatalogDirectory` |
| `CATALOG_DOCUMENT_TYPES` | `INVOICE` | type `CatalogDocumentType` |
| `CATALOG_DIRECTORY_INFO` | per directory: `name`, `description`, optional `country` | documented or public facts only; `NEA` says the vendor gives no explanation |
| `CATALOG_SCHEME_CODES` | codes proven accepted by the API (`0007`, `0088`, `0192`, `0184`, `0037`, `0213`, `0060`, `9908`, `9925` observed accepted; more by probe) | type `CatalogSchemeCode`; the query type is `CatalogSchemeCode \| (string & {})` |
| `CATALOG_SCHEME_CODE_INFO` | per known code: `name`, `description` | |
| `ENDPOINTS.catalog.company` | `/rest/edi/v1/catalog/routeselector/companies` | |
| `ENDPOINTS.catalog.address` | `/rest/edi/v1/catalog/routeselector/addresses` | |

## Queries

### CatalogQueryBase (shared)

| Field | Type | Required | Rule |
|---|---|---|---|
| `code` | string | yes | exactly four digits (`^\d{4}$`, refused locally otherwise, R4b); unknown four-digit codes are refused by the API with 400 |
| `documentTypes` | `CatalogDocumentType[]` | no, default `['INVOICE']` | entries in the closed list; empty array means the default |
| `directories` | `CatalogDirectory[]` | no | entries in the closed list; empty array omits the parameter |
| `directoryOrder` | `CatalogDirectory[]` | no | entries in the closed list; sent comma-joined; empty array omits it |
| `sender` | string | no | pass-through, not validated |
| `tenantId` | string | no | the sender's Kivra tenant id; pass-through |

### CatalogOrganizationQuery = base + `{ organizationNumber: string }` (non-blank)

### CatalogAddressQuery = base + `{ address: string }` (non-blank)

The two are separate interfaces, so passing both identifiers or neither is a compile error; the
runtime check (FR-047) covers JavaScript callers.

## Answer

### RouteSelection

| Field | Type | Notes |
|---|---|---|
| `preferredRoute` | `CatalogRoute` (optional) | the API sends `null` when nothing matched; the schema turns it into an absent property |
| `routes` | `CatalogRoute[]` | `[]` when nothing matched; defaulted by the schema |
| `error` | `unknown` (optional) | the API sends `null` today (not in the vendor spec, `D-CATALOG-ERROR-FIELD`); kept as received, meaning of a non-null value not yet observed |
| `[key: string]` | `unknown` | unknown fields kept |

### CatalogRoute

| Field | Type | Notes |
|---|---|---|
| `directory` | `CatalogDirectory \| (string & {})` | unknown directories kept as received |
| `address` | string | the recipient's address in that directory |
| `format` | string | document format to send |
| `code` | string | scheme code of the address |
| `infolink` | `InfolinkRoute` (optional) | present for routes sent through Infolink |
| `[key: string]` | `unknown` | |

All route fields are optional in the schema (the vendor spec declares none required).

### InfolinkRoute: `{ address?: string; messageType?: string; [key: string]: unknown }`

## Helper result (`/helpers`)

`Reachability = { reachable: false } | { reachable: true; directory?: string; format?: string; address?: string; infolink?: InfolinkRoute; source: 'preferred' | 'first-route' }`

## Validation rules and where they live

| Rule | Where | Error |
|---|---|---|
| `code` exactly four digits (`^\d{4}$`, never trimmed); identifier non-blank strings | `src/catalog/checks.ts` | `request_invalid`, field name |
| both or neither identifier (JS callers) | `src/catalog/checks.ts` | `request_invalid`, `organizationNumber` and `address` |
| list entries inside closed lists | `src/catalog/checks.ts` | `request_invalid`, bare field name (`directories`, `directoryOrder` or `documentTypes`), never the value |
| `null` preferredRoute, empty routes means empty selection | `src/schemas/catalog.ts` | none (result) |
| non-JSON 404 | transport mapping (D-ROUTE-404) | `route_not_found` |
| catalog 400, including `compositeFault` without `paramValues` | `src/errors/map.ts` (operation `catalog.*`) | `bad_request` |

## State transitions

None: both operations are stateless reads.

## Relationships

`RouteSelection 1..* CatalogRoute 0..1 InfolinkRoute`. Nothing links to Omni send or Channel Lookup
types; a caller maps a selection to a sending decision itself.
