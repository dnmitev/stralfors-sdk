# Contract: public API additions

Additive only (minor release). Names are final unless the audit says otherwise; documentation
comments on every export are part of the contract (Principle II).

## `StralforsClient.catalog`

```ts
interface CatalogApi {
  /** selects a route for a company by organisation number; checked locally first (FR-047) */
  routeForOrganization(query: CatalogOrganizationQuery, opts?: CallOptions): Promise<RouteSelection>;
  /** selects a route for an electronic address; checked locally first (FR-047) */
  routeForAddress(query: CatalogAddressQuery, opts?: CallOptions): Promise<RouteSelection>;
}
```

Both operations: `GET`, repeatable after one 401 replay (every GET), `AbortSignal` through
`CallOptions`, no retry on other statuses.

## Wire mapping

| SDK | Vendor operation | Query |
|---|---|---|
| `routeForOrganization` | `GET /rest/edi/v1/catalog/routeselector/companies` | `code`, `organizationNumber`, `documentTypes` (repeated), `directories` (repeated), `directoryOrder` (comma list), `sender`, `tenantId` |
| `routeForAddress` | `GET /rest/edi/v1/catalog/routeselector/addresses` | `code`, `address`, then the same |

Headers: `Accept: application/json`, `Authorization: Bearer <token>` (scope `catalogsearch.read`).
Hosts: `https://test.api.stralfors.com`, `https://api.stralfors.com`.

## Status mapping

| HTTP | Result |
|---|---|
| 200 with routes | `RouteSelection` |
| 200 without routes (`preferredRoute: null`, `routes: []`, `error: null`; observed) | `RouteSelection` with `routes: []`, no `preferredRoute` |
| 404 without JSON body | throws `route_not_found` (D-ROUTE-404) |
| 400 (including `compositeFault` bodies) | throws `bad_request`, never `validation_failed`; `fields` is `['code']` when the vendor message contains the phrase `ICD code not valid`, otherwise empty (R4b) |
| 401, 403 | throws `auth`, `forbidden` |
| 429 | throws `rate_limited` (retryable) |
| 5xx, reset | throws `upstream` (retryable) |
| schema mismatch | throws `schema` (paths only) |

## Local errors (`request_invalid`, field names only)

`code`, `organizationNumber`, `address`, `documentTypes`, `directories`, `directoryOrder`.

## Constants and types exported from the main entry

`CATALOG_DIRECTORIES`, `CATALOG_DIRECTORY_INFO`, `CATALOG_SCHEME_CODES`, `CATALOG_SCHEME_CODE_INFO`,
`CATALOG_DOCUMENT_TYPES`, `CatalogDirectory`, `CatalogSchemeCode`, `CatalogDocumentType`,
`CatalogOrganizationQuery`, `CatalogAddressQuery`, `RouteSelection`, `CatalogRoute`,
`InfolinkRoute`, `CatalogApi`.

## Helper exported from `/helpers`

`routeReachability(selection: RouteSelection): Reachability` (pure, no I/O).

## Not in the contract

No new error kind; no change to existing exports; no `actionId` on catalog calls; no sending
operation.
