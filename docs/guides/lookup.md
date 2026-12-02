# Channel Lookup

Channel Lookup tells you which digital channels can reach a recipient before you send. A lookup is
asynchronous: you start it, get a correlation id, then read until the result is ready. All values
below are synthetic.

## Personal data

Candidates are personal data (personal or organisation numbers, contact details). The SDK sends
them in request bodies only, never in URLs, and never puts them in errors or events
([ADR 0036](../adr/0036-lookup-personal-data.md)). Do not log the requests or raw answers either.
For the extended lookup, use a label as `referenceId`, not a personal number.

## Plain lookup

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { mapLookup, waitForLookup } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const candidates = ['190001019999', '190002029998']; // 1 to 1000, synthetic numbers
const { correlationId } = await client.lookup.start({ channels: ['Kivra', 'eInvoiceB2C'], candidates });

const read = await waitForLookup((opts) => client.lookup.read(correlationId, opts));
if (read.state === 'pending') {
  // not ready after 10 reads, or an unknown id (the API does not tell them apart): try again later
} else {
  const { results, unrecognised } = mapLookup(candidates, read);
  for (const r of results) {
    if ('failed' in r) console.log(r.channel, r.reason); // 'not_configured' | 'error'
    else console.log(r.channel, r.available); // one boolean per candidate, in input order
  }
  console.log(unrecognised); // matches the SDK could not tie to an input candidate
}
```

`start` checks the request locally first: 1 to 4 channels from `LOOKUP_CHANNELS`, 1 to 1000
candidates of 1 to 40 characters. A failure is `request_invalid` naming top-level fields only.

### Raw answer and `mapLookup`

`read` returns the answer as typed: per channel only the candidates it **matched**, spelled as the
server normalised them, plus a vendor error sentence when the channel failed
([D-LOOKUP-MATCHED-ONLY](../drift.md#d-lookup-matched-only)). `mapLookup` turns this into one
boolean per input candidate ([ADR 0037](../adr/0037-lookup-mapping-helpers.md)):

- candidates are compared on letters and digits only, ignoring case, so `19000101-9999` matches
  `190001019999`; an empty candidate never matches;
- a failed channel gets `{ failed: true, reason }` with a fixed reason: `not_configured` when the
  channel is not set up for your client, otherwise `error`. Vendor sentences are never returned.

## Extended lookup

The extended lookup checks richer recipient data per candidate. It was observed to be served only
on PROD ([D-LOOKUP-EXTENDED-PROD-ONLY](../drift.md#d-lookup-extended-prod-only)); on an
environment that does not serve it you get the server's error.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { mapExtendedLookup, waitForLookup } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const { correlationId } = await client.lookup.startExtended({
  candidates: [
    { referenceId: 'customer-a', kivraRecipient: { ssn: '190001019999' } },
    { referenceId: 'customer-b', einvoiceB2CRecipient: { ssn: '190002029998', zipCode: '00000' } },
  ],
});

const read = await waitForLookup((opts) => client.lookup.readExtended(correlationId, opts), { attempts: 20, intervalMs: 500 });
if (read.state === 'done') {
  const { results, failedChannels } = mapExtendedLookup(['customer-a', 'customer-b'], read);
  for (const r of results) console.log(r.referenceId, r.available, r.notAvailable, r.missing === true);
  for (const f of failedChannels) console.log(f.channel, f.reason); // failed for the whole lookup
}
```

Each candidate needs a unique `referenceId` (1 to 100 characters) and data for at least one
channel; the type enforces the latter. `mapExtendedLookup` keeps your order when you pass the
reference ids and marks ids the server did not answer with `missing: true`.

## Waiting

`waitForLookup(read, { attempts, intervalMs, signal })` reads until the result is done, at most
`attempts` times (default 10) with `intervalMs` between reads (default 1000 ms)
([ADR 0038](../adr/0038-wait-for-lookup.md)). At the limit it returns the last `pending` read; it
does not throw. `pending` can also mean an unknown correlation id, so decide yourself how long to
keep trying. `signal` is passed to every read and aborts the wait with `cancelled`.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { waitForLookup } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;
declare const correlationId: string;

const read = await waitForLookup((opts) => client.lookup.read(correlationId, opts), {
  signal: AbortSignal.timeout(15_000),
});
console.log(read.state);
```

A correlation id must be a UUID; anything else fails locally with `request_invalid` and never
reaches a URL.
