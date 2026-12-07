# @dnmitev/stralfors-sdk

Unofficial TypeScript SDK for the PostNord Strålfors APIs: API Omni (invoices and letters), Channel Lookup,
Track & Trace and EDI Catalog Search.

> **Not affiliated with or endorsed by PostNord Strålfors.** This is an independent open-source project.
> "PostNord Strålfors" is used only to name the APIs it talks to. The package and code names
> use the ASCII spelling `stralfors`.

- Typed requests, results and errors for every operation.
- mTLS and OIDC client credentials handled for you; one token fetch shared by concurrent calls.
- Send is never retried and always tells you whether the request may have reached the API.
- No logging and no telemetry dependency; an `onEvent` hook feeds your own logger and metrics.
- Two runtime dependencies (`undici`, `zod`). ESM and CommonJS builds with their own declarations.

## Install

```sh
npm install @dnmitev/stralfors-sdk
```

Requires Node.js 24 or later. Works with `import` and `require`:

```js
import { createClient } from '@dnmitev/stralfors-sdk';        // ESM
const { createClient } = require('@dnmitev/stralfors-sdk');   // CommonJS
```

Optional helpers (offline rule check, lookup and tracking mapping, polling, formatting) live in a
second entry point, `@dnmitev/stralfors-sdk/helpers`.

## Quickstart

All values below are placeholders.

```ts
import { createClient, isStralforsError, type InvoiceDocument } from '@dnmitev/stralfors-sdk';

declare const document: InvoiceDocument; // built by your application

const client = createClient({
  environment: 'test', // or 'prod'; picks the base URL
  credentials: {
    clientId: 'example-client-id',
    clientSecret: 'example-client-secret',
    cert: { path: '/path/to/client.pem' },
    key: { path: '/path/to/client.key' },
    passphrase: 'example-passphrase', // only for an encrypted key
  },
});

const info = await client.omni.apiInfo(); // health and lifecycle of the API
console.log(info.status);

const request = {
  actionId: '3f2b8c1e-5d4a-4e7b-9a61-0c8d2e4f6a1b', // your agreement id
  consignmentId: 'EXAMPLE-0000000001', // your unique id for this send
  document,
};

try {
  await client.omni.invoices.validate(request); // server dry run, never sends
  const receipt = await client.omni.invoices.send(request);
  console.log(receipt.status, receipt.consignmentId);
} catch (e) {
  if (isStralforsError(e) && e.kind === 'validation_failed') console.log(e.violations);
  else throw e;
} finally {
  await client.close();
}
```

## Operations

| Group | Calls |
|---|---|
| `client.omni.invoices`, `client.omni.letters` | `channels`, `templates`, `rules`, `example`, `validate`, `send` |
| `client.lookup` | `start`, `read`, `startExtended`, `readExtended` |
| `client.tracking` | `search`, `history` |
| `client.catalog` | `routeForOrganization`, `routeForAddress` ([guide](docs/guides/catalog.md)) |

## Credentials

You need an API user from PostNord Strålfors: an OIDC client id and secret, and an mTLS client certificate
with its private key. Pass each PEM item as `{ path }`, PEM text or bytes. The SDK reads and checks
everything in `createClient`: an unreadable file, a wrong passphrase, a key that does not belong to
the certificate or an expired certificate throws a `config` error that names the field, never its
value.

Keep credentials outside the repository (a secret manager or environment-provided files). Rotate
them on a live client with `client.setCredentials(...)`; calls in flight finish on the old ones.

## PROD warning

The SDK behaves the same in TEST and PROD; the environment is chosen once in `createClient`.

- **`send(request, { test: true })` on PROD is a real send.** The test flag does not make it a dry
  run: the document is processed, can reach a real recipient and reserves the consignment id.
- **`validate` is the only side-effect-free check.** It always calls the dry-run route with a
  throw-away consignment id (your id stays free for the real send). On PROD the SDK also checks
  that the answer proves a dry run and throws `not_dry_run` otherwise.

## Errors

Every failure is a `StralforsError`. Recognise it with `isStralforsError(e)` (works across the ESM
and CommonJS builds) and branch on `e.kind`, never on `e.message`. Messages are fixed per kind and
never contain ids, payload values, headers or tokens; raw vendor text is kept in non-enumerable
fields (`detail`, `rawBody`, ...) so it does not leak into logs by accident.

| Kind | Meaning | `retryable` |
|---|---|---|
| `config` | bad options or credentials, call after `close()` | no |
| `request_invalid` | a local check failed before any request; `fields` names the paths | no |
| `validation_failed` | the server rejected the document; `violations` lists the rules | no |
| `conflict` | the consignment id was already received | no |
| `auth`, `forbidden`, `tls` | credentials, permissions or certificate | no |
| `rate_limited` | HTTP 429; `retryAfterMs` when the server says | yes |
| `upstream`, `timeout` | server failure, lost connection, timeout | yes |
| `cancelled` | your `AbortSignal` fired | no |

The full list is in `ERROR_KINDS` and the [API reference](#documentation).

### Send outcome and resending

Send is never retried by the SDK. Every error thrown by `send` carries `outcome`:

- `not_sent`: the request did not reach the API, or the API refused it (any 4xx). Fix the cause
  and send again with the same consignment id.
- `unknown`: the request may have been received (timeout, lost connection, 5xx, abort after the
  body left). Resend **with the same consignment id**. A `conflict` on the resend means the first
  attempt was received; treat it as success.

```ts
import { isStralforsError, type InvoiceDocument, type SendRequest, type StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
declare const request: SendRequest<InvoiceDocument>;

async function sendOnce(): Promise<'sent' | 'already_received'> {
  try {
    await client.omni.invoices.send(request);
    return 'sent';
  } catch (e) {
    if (isStralforsError(e) && e.kind === 'conflict') return 'already_received';
    if (isStralforsError(e) && e.outcome === 'unknown') {
      // may have been received: resend later with the same consignment id
    }
    throw e;
  }
}
```

The API remembers a consignment id per agreement for a limited time (observed: 35 days on PROD,
7 days on TEST, test-flag sends included). Resend within that window. See the
[sending guide](docs/guides/sending.md).

## Documentation

- [Sending and idempotency](docs/guides/sending.md): outcomes, receipts, archiving attachments
- [Validation](docs/guides/validation.md): automatic checks, rule trees and `localCheck`, dry run
- [Channel Lookup](docs/guides/lookup.md)
- [Track & Trace](docs/guides/tracking.md)
- [EDI Catalog Search](docs/guides/catalog.md): `client.catalog.routeForOrganization` and `routeForAddress` pick a delivery route for a recipient
- [Sweden and Norway](docs/guides/countries.md): what differs per agreement, and what the API does not check
- [Logging, metrics and tracing](docs/guides/logging-and-tracing.md)
- [Observed API behaviour](docs/drift.md) and [design decisions](docs/adr/README.md)
- [Demo slides](docs/slides/README.md): a 15-minute tour of the SDK for developers, [live deck](https://dnmitev.github.io/stralfors-sdk/)
- API reference: generated from the TSDoc comments with `npx typedoc` (output in `reports/api`)

## Security

See [SECURITY.md](SECURITY.md). Never put real personal data, credentials or certificates in an
issue.

## License

Apache-2.0. See [LICENSE](LICENSE). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
