# EDI Catalog Search

The catalog tells you which route reaches a recipient (a directory, an address and a document
format) before you send an e-invoice. Both searches are plain reads: one call, one answer. The
calling client needs the `catalogsearch.read` scope. All values below are synthetic.

## Identifiers in the URL

The vendor takes the organisation number or address in the **query string**. Gateways, proxies and
load balancers on the way may log URLs, so treat those logs as holding identifiers. The SDK never
puts them in errors or events.

## Route by organisation

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const selection = await client.catalog.routeForOrganization({ code: '0007', organizationNumber: '0000000000' });
if (selection.preferredRoute === undefined) console.log('no route');
else console.log(selection.preferredRoute.directory, selection.preferredRoute.address);
```

`code` is the scheme code of the identifier (an ISO 6523 ICD code or a Peppol 99xx scheme code): exactly four digits, checked before sending.
`documentTypes` defaults to `['INVOICE']`.

## Route by address

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const selection = await client.catalog.routeForAddress({ code: '0007', address: 'example.com:0000' });
console.log(selection.routes.length);
```

## Choosing directories

`directories` limits the search; `directoryOrder` says which directory wins. Both take names from
`CATALOG_DIRECTORIES`, and an empty list leaves the choice to the API. Names outside the list are
refused locally (`request_invalid`).

```ts
import { CATALOG_DIRECTORIES, CATALOG_DIRECTORY_INFO, type StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

for (const d of CATALOG_DIRECTORIES) console.log(d, CATALOG_DIRECTORY_INFO[d].description);

await client.catalog.routeForOrganization({
  code: '0007',
  organizationNumber: '0000000000',
  directories: ['PEPPOL', 'KIVRA'],
  directoryOrder: ['KIVRA', 'PEPPOL'],
});
```

`tenantId` (the sender's Kivra tenant id) and `sender` are optional and passed through unchecked;
a Kivra search was observed to work without them
([D-CATALOG-TENANT-OPTIONAL](../drift.md#d-catalog-tenant-optional)).

## Scheme codes

`CATALOG_SCHEME_CODES` lists the codes observed accepted, `CATALOG_SCHEME_CODE_INFO` says what they
are. The type is open: any four-digit string compiles, and whether the API knows it stays with the
API, which refuses an unknown code with `bad_request`
([D-CATALOG-ICD-CODE](../drift.md#d-catalog-icd-code)).

```ts
import { CATALOG_SCHEME_CODES, CATALOG_SCHEME_CODE_INFO, type CatalogSchemeCode } from '@dnmitev/stralfors-sdk';

const code: CatalogSchemeCode | (string & {}) = '0184'; // a listed code or any other four digits
for (const c of CATALOG_SCHEME_CODES) console.log(c, CATALOG_SCHEME_CODE_INFO[c].name);
console.log(code);
```

## Reading an empty selection

A search that matches nothing is **not an error**: the API answers 200 with no preferred route and
no routes ([D-CATALOG-NO-MATCH-200](../drift.md#d-catalog-no-match-200)). The SDK returns
`routes: []` and leaves `preferredRoute` absent. An identifier that does not exist looks the same.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const selection = await client.catalog.routeForOrganization({ code: '0007', organizationNumber: '0000000000' });
if (selection.routes.length === 0) console.log('recipient not reachable through the catalog');
```

## routeReachability

`routeReachability` (from the helpers entry point) reduces a selection to the route to use: the
preferred route, else the first listed route. It is pure and never throws.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { routeReachability } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const r = routeReachability(await client.catalog.routeForOrganization({ code: '0007', organizationNumber: '0000000000' }));
if (r.reachable) console.log(r.source, r.directory, r.format, r.address);
else console.log('not reachable');
```

## Errors

Branch on `e.kind`, never on the message.

```ts
import { isStralforsError, type StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

try {
  await client.catalog.routeForAddress({ code: '0007', address: 'example.com:0000' });
} catch (e) {
  if (!isStralforsError(e)) throw e;
  switch (e.kind) {
    case 'request_invalid': // a local check failed; e.fields names the parameters
    case 'bad_request': // the API refused the query
    case 'route_not_found': // a 404 without a JSON body
    case 'forbidden': // the client lacks the catalog scope
      break;
    default:
      if (e.retryable) console.log('try again later');
      else throw e;
  }
}
```

A 400 from a catalog operation is `bad_request`, never `validation_failed`. Its `fields` is
`['code']` when the API says the scheme code is not valid, otherwise empty: the API names no
parameter in its other refusals, and vendor-controlled keys are never exposed
([D-CATALOG-ERROR-SHAPE](../drift.md#d-catalog-error-shape)).

## Checking the scope

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const canSearch = (await client.scopes()).includes('catalogsearch.read');
```

## Unverified

Only the empty answer has been observed. The fields of a **found route** (`directory`, `address`,
`format`, `infolink`) and the meaning of a **non-null `error`** in the answer are unverified. The
SDK keeps both as received ([D-CATALOG-ERROR-FIELD](../drift.md#d-catalog-error-field)): check
fields before you rely on them, and do not treat a non-null `error` as success or failure.
