---
marp: true
theme: default
paginate: true
size: 16:9
title: Stralfors SDK demo
description: What the unofficial TypeScript SDK for the PostNord Strålfors APIs does, in 15 minutes.
---

# Stralfors SDK

Unofficial TypeScript SDK for the PostNord Strålfors APIs:
API Omni (invoices and letters), Channel Lookup, Track & Trace, EDI Catalog Search

`@dnmitev/stralfors-sdk` · Updated 2026-12-07

<!-- Not affiliated with or endorsed by PostNord Strålfors. All values on these slides are synthetic. -->

---

## Why an SDK

- Typed requests, results and errors for every operation
- mTLS and OIDC client credentials handled; one token fetch shared by concurrent calls
- Undocumented API rules checked before the request leaves your process
- Send is never retried and always tells you whether it may have reached the API
- No logging, no telemetry: an `onEvent` hook feeds your own logger
- Two runtime dependencies (`undici`, `zod`)

<!-- The value over hand-rolled HTTP calls: certificates, tokens, hidden validations and safe errors are solved once. -->

---

## Install and entry points

`npm install @dnmitev/stralfors-sdk`

```ts
import { createClient, isStralforsError } from '@dnmitev/stralfors-sdk';
import { localCheck, mapLookup, waitForLookup } from '@dnmitev/stralfors-sdk/helpers';
```

- Node.js 24+, ESM and CommonJS builds, each with its own type declarations
- Main entry: client, types, errors. `/helpers`: offline rule check, lookup and tracking mapping, polling, formatting

---

## Create a client

```ts
import { createClient } from '@dnmitev/stralfors-sdk';

const client = createClient({
  environment: 'test', // or 'prod': picks the base URL
  credentials: {
    clientId: 'example-client-id',
    clientSecret: 'example-client-secret',
    cert: { path: '/path/to/client.pem' },
    key: { path: '/path/to/client.key' },
  },
});

const info = await client.omni.apiInfo(); // health and lifecycle of the API
console.log(info.status);
```

<!-- createClient reads and checks every credential up front: unreadable file, wrong passphrase, mismatched key or expired certificate throws a config error naming the field, never its value. Rotate with client.setCredentials; finish with client.close(). -->

---

## Validation in three layers

1. **Automatic checks** inside `validate` and `send`: basic request rules (ids, required parts, date formats) fail fast as `request_invalid`, before any request
2. **Offline rule check** (`localCheck`): the document against the rule tree for a channel, no network
3. **Server dry run** (`validate`): the vendor's own validation, never sends

Local checks only report what they are certain of; anything uncertain is left to the dry run.

<!-- False rejections are worse than late ones, so a rule the SDK cannot evaluate with certainty yields no finding. -->

---

## Offline check with the rule tree

```ts
import type { InvoiceDocument, StralforsClient } from '@dnmitev/stralfors-sdk';
import { localCheck, parseRules } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;
declare const document: InvoiceDocument;

const tree = await client.omni.invoices.rules({ channel: 'Kivra', templateStandardId: 0 });
const findings = localCheck(document, parseRules(tree)); // offline, never throws

for (const f of findings) console.log(f.path, f.ruleId, f.message);
```

Fetch the rules once per channel and template, then check many documents without calling the API.

---

## Server dry run

```ts
import { isStralforsError, type InvoiceDocument } from '@dnmitev/stralfors-sdk';
import type { SendRequest, StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
declare const request: SendRequest<InvoiceDocument>;

try {
  const result = await client.omni.invoices.validate(request); // dry run, never sends
  console.log(result.ok);
} catch (e) {
  if (isStralforsError(e) && e.kind === 'validation_failed') {
    for (const v of e.violations) console.log(v.ruleId, v.path);
  } else throw e;
}
```

<!-- validate uses a throw-away consignment id, so the real id stays free. On PROD the SDK also checks the answer proves a dry run (not_dry_run otherwise). -->

---

## Sending: two outcomes

Send is **never retried** by the SDK. Every error thrown by `send` carries `outcome`:

- `not_sent`: the request did not reach the API, or the API refused it (4xx).
  Fix the cause, send again with the same consignment id.
- `unknown`: it may have been received (timeout, lost connection, 5xx).
  Resend with **the same consignment id**; a `conflict` on the resend means the first attempt arrived.

<!-- The API remembers a consignment id per agreement for a limited time; resend within that window. -->

---

## Sending in code

```ts
import { isStralforsError, type InvoiceDocument } from '@dnmitev/stralfors-sdk';
import type { SendRequest, StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
declare const request: SendRequest<InvoiceDocument>;

try {
  const receipt = await client.omni.invoices.send(request); // never retried
  console.log(receipt.status, receipt.consignmentId);
} catch (e) {
  if (isStralforsError(e) && e.kind === 'conflict') console.log('already received');
  else if (isStralforsError(e) && e.outcome === 'unknown') console.log('resend, same id');
  else throw e;
}
```

---

## PROD warning

- The SDK behaves the same in TEST and PROD; the environment is chosen once in `createClient`
- **`send(request, { test: true })` on PROD is a real send.** The document is processed, can reach a real recipient and reserves the consignment id
- **`validate` is the only side-effect-free check**

<!-- This is the one slide to remember. -->

---

## Channel Lookup

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { mapLookup, waitForLookup } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const candidates = ['190001019999', '190002029998']; // synthetic numbers
const { correlationId } = await client.lookup.start({ channels: ['Kivra'], candidates });
const read = await waitForLookup((opts) => client.lookup.read(correlationId, opts));

if (read.state === 'done') {
  for (const r of mapLookup(candidates, read).results) {
    if (!('failed' in r)) console.log(r.channel, r.available); // one boolean per candidate
  }
}
```

<!-- Candidates travel only in the request body, never in a URL. startExtended / readExtended / mapExtendedLookup do the same per recipient. -->

---

## Track & Trace

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { latestDocument, trackedDocument } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const page = await client.tracking.search({ invoiceNumber: '900001' });
const latest = latestDocument(page.documents); // a resend adds a document; pick the newest
console.log(latest === undefined ? 'not found' : trackedDocument(latest).outcome);
```

- Search by exactly one key (invoice number, external document id, ...); page with `lastDocumentId`
- A resend creates a new document, so one invoice number can match several: `latestDocument` picks the current one, `documents[0]` may be the old rejected attempt
- `trackedDocument` maps raw statuses to a small outcome model

---

## EDI Catalog Search

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const org = await client.catalog.routeForOrganization({ code: '0007', organizationNumber: '0000000000' });
const adr = await client.catalog.routeForAddress({ code: '0007', address: 'example.com:0000' });

if (org.preferredRoute === undefined) console.log('no route'); // a match-less search is a 200, not an error
else console.log(org.preferredRoute.directory, org.preferredRoute.address);
console.log(adr.routes.length);
```

- Which route reaches a recipient (directory, address, format) before you send an e-invoice; needs the `catalogsearch.read` scope
- `code` is the scheme code of the identifier: four digits, checked before sending
- Found-route fields and a non-null `error` are **unverified**: only the empty answer has been observed. Check before relying on them

<!-- The vendor takes the identifier in the query string, so gateway logs may hold it; the SDK never puts it in errors or events. An unknown identifier looks like an empty selection. -->

---

## Catalog value lists and reachability

```ts
import { CATALOG_DIRECTORIES, CATALOG_DIRECTORY_INFO, type StralforsClient } from '@dnmitev/stralfors-sdk';
import { routeReachability } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

for (const d of CATALOG_DIRECTORIES) console.log(d, CATALOG_DIRECTORY_INFO[d].description);

const r = routeReachability(await client.catalog.routeForOrganization({
  code: '0007', organizationNumber: '0000000000', directories: ['PEPPOL', 'KIVRA'],
}));
console.log(r.reachable ? `${r.source} ${r.directory} ${r.address}` : 'not reachable');
```

- Closed lists with explanations: `CATALOG_DIRECTORIES` and `CATALOG_DIRECTORY_INFO`; other names are refused locally (`request_invalid`)
- `CATALOG_SCHEME_CODES` and `CATALOG_SCHEME_CODE_INFO`: codes observed accepted; any four digits compile, the API decides (`bad_request`)
- `routeReachability`: the preferred route, else the first listed; pure, never throws

---

## Typed errors

<style scoped>table { font-size: 0.8em; }</style>

`isStralforsError(e)`, then branch on `e.kind`. Messages never contain ids.

| Kind | Meaning | `retryable` |
|---|---|---|
| `request_invalid` | local check failed, no request made | no |
| `validation_failed` | server rejected it (`violations`) | no |
| `conflict` | consignment id already received | no |
| `auth` `forbidden` `tls` | credentials, permissions, certificate | no |
| `rate_limited` `upstream` `timeout` | 429, server fault, lost connection | yes |

<!-- isStralforsError works across the ESM and CommonJS builds; instanceof does not. Messages are fixed per kind. Raw vendor text is kept in non-enumerable fields so it does not leak into logs by accident. Full list: ERROR_KINDS. -->

---

## Observability with `onEvent`

```ts
import { createClient, type Credentials } from '@dnmitev/stralfors-sdk';

declare const credentials: Credentials;

const client = createClient({
  environment: 'test',
  credentials,
  onEvent: (e) => {
    // operation, method, status, durationMs, retried, errorKind: no ids, no payloads
    console.log(e.operation, e.status, e.durationMs, e.errorKind ?? 'ok');
  },
});
```

```text
omni.invoices.send 201 412.7 ok
```

---

## How it is built

- Test-first, with tests and code written by separate agents; every phase audited
- Type tests for every public operation; committed public API report
- Mutation testing on core logic (release gate: 80%)
- Property-based tests: parsers and error mapping never throw, never leak planted ids
- Consumer matrix: ESM and CommonJS, Node.js 24 and latest, TypeScript 6
- Secret scan and public-safety check on every change
- Every code example in the docs compiles in CI, **including these slides**

---

## Read more

- README: install, quickstart, credentials, errors
- Guides in `docs/guides/`: sending, validation, Channel Lookup, Track & Trace, EDI Catalog Search, logging and tracing
- `docs/drift.md`: where the API differs from its documentation, and how the SDK handles it
- `docs/adr/`: design decisions
- API reference: `npx typedoc`

---

# Questions?

`github.com/dnmitev/stralfors-sdk`
