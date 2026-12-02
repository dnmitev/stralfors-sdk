# Sending and idempotency

How `send` behaves, how to resend safely and how to archive what you sent. All values are
synthetic.

## The consignment id is your idempotency key

Every send carries an agreement id (`actionId`, a UUID) and a consignment id (10 to 50 characters)
that you choose. The API remembers each (consignment id, agreement id) pair for a limited time
(observed: 35 days on PROD, 7 days on TEST, test-flag sends included, see
[D-OMNI-DUPLICATE-WINDOW](../drift.md#d-omni-duplicate-window)). Within that window a second send
with the same pair is refused with `conflict`. A send refused with a 400 does not reserve the pair.

Derive the consignment id from your own record (for example your invoice id plus a version) and
store it **before** you send, so a crash between "send" and "save result" can be recovered by
resending with the same id.

## Send is never retried

The SDK sends once. It does not repeat a send after a 401, a timeout or a lost connection
([ADR 0012](../adr/0012-send-never-retried.md)). Every error thrown by `send` says whether the
request may have reached the API:

| `outcome` | When | What to do |
|---|---|---|
| `not_sent` | local check failed, aborted before the body left, or the API answered 4xx | fix the cause; resend with the same id |
| `unknown` | timeout, lost connection, 5xx, abort after the body left | resend with the same id; `conflict` means it was received |

```ts
import { isStralforsError, type InvoiceDocument, type SendReceipt, type SendRequest, type StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
declare const request: SendRequest<InvoiceDocument>;

type Result = { state: 'sent'; receipt: SendReceipt } | { state: 'already_received' } | { state: 'retry_later' } | { state: 'rejected' };

async function sendInvoice(): Promise<Result> {
  try {
    return { state: 'sent', receipt: await client.omni.invoices.send(request, { signal: AbortSignal.timeout(60_000) }) };
  } catch (e) {
    if (!isStralforsError(e)) throw e;
    if (e.kind === 'conflict') return { state: 'already_received' }; // an earlier attempt got through
    if (e.outcome === 'unknown' || e.retryable) return { state: 'retry_later' }; // same consignment id
    return { state: 'rejected' }; // not_sent and not retryable: fix the request first
  }
}
```

`retryable` is `true` for `rate_limited`, `upstream` and `timeout`. On `rate_limited`,
`retryAfterMs` holds the server's hint when it sent a readable one.

## Receipts

The API answers an accepted send without an id
([D-OMNI-SEND-NO-ID](../drift.md#d-omni-send-no-id)). The SDK builds the receipt from your request:

- `status`: always `'accepted'`
- `consignmentId`: the id you sent
- `externalDocId`: `documentHeader.sTT.externalDocId` of the request, your Track & Trace reference
- `attachments`: SHA-256 and decoded size of every embedded attachment, in document order

Use `externalDocId` (or the invoice number) to find the document later in
[Track & Trace](tracking.md).

## The test flag

`send(request, { test: true })` sends to the API's test path. **On PROD that is still a real
send**: it is processed, may reach a recipient and reserves the consignment id
([D-OMNI-PROD-TEST-FLAG-REAL](../drift.md#d-omni-prod-test-flag-real)). Use
[`validate`](validation.md#dry-run) for a check without side effects. The flag accepts only a
boolean; anything else is a `config` error before any request.

## Archiving attachments before send

The SDK never stores documents ([ADR 0022](../adr/0022-no-document-storage-digests-on-receipt.md)).
It returns the SHA-256 of every embedded attachment on the receipt, on every send error and in the
send event, so you can prove that the archived bytes are the bytes that were sent.

Archive first, keyed by consignment id and digest, then send, then match the receipt:

```ts
import type { InvoiceDocument, StralforsClient } from '@dnmitev/stralfors-sdk';
import { pdfAttachment } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;
declare const document: InvoiceDocument;
declare const pdf: Uint8Array;
declare const archive: {
  put(key: string, bytes: Uint8Array): Promise<void>;
  markSent(key: string): Promise<void>;
};

const consignmentId = 'EXAMPLE-INV-0001-V1';
const { object, sha256, size } = pdfAttachment(pdf, 'invoice-0001.pdf');

// 1. Archive before the send, so nothing can be sent that was not archived.
const key = `${consignmentId}/${sha256}`;
await archive.put(key, pdf);

// 2. Embed the attachment and send.
const withPdf: InvoiceDocument = {
  ...document,
  invoice: {
    ...document.invoice,
    additionalDocumentReference: [{ documentType: 'Invoice', attachment: { embeddedDocumentBinaryObject: object } }],
  },
};
const receipt = await client.omni.invoices.send({
  actionId: '3f2b8c1e-5d4a-4e7b-9a61-0c8d2e4f6a1b',
  consignmentId,
  document: withPdf,
});

// 3. The receipt digests must match what was archived.
const sent = receipt.attachments.find((a) => a.sha256 === sha256 && a.size === size);
if (sent === undefined) throw new Error('archived attachment was not part of the send');
await archive.markSent(key);
```

On an error, `e.attachments` lists the same digests, so an `unknown` outcome can still be tied to
the archived files. The `onEvent` hook also receives them for send calls.

## Request size

The vendor's size limit is not documented. Set `maxRequestBytes` on the client to refuse large
bodies locally: the send fails with `request_invalid` and `outcome: 'not_sent'`, and `fields` names
the attachments, largest first, with their decoded sizes. Off by default.

## Cancellation

Pass `signal` to any call. An abort settles the call with `cancelled` within about 100 ms. For a
send, `outcome` is `not_sent` if the body had not left yet and `unknown` otherwise
([ADR 0042](../adr/0042-cancellation-guarantees.md)).
