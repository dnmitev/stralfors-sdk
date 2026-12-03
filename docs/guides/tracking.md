# Track & Trace

Track & Trace shows what happened to a sent document per channel. All values below are synthetic.

## Finding a document

The send answer carries no tracking id ([D-TT-IDS-NOT-FROM-SEND](../drift.md#d-tt-ids-not-from-send)).
Search by exactly one key: the invoice number, your external document reference
(`documentHeader.sTT.externalDocId`, also on the send receipt) or the tracking document id. A query
with none or several keys does not compile.

```ts
import type { StralforsClient, TrackedDocumentRaw } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const all: TrackedDocumentRaw[] = [];
let lastDocumentId: string | undefined;
for (;;) {
  const page = await client.tracking.search({
    extDocumentId: 'EXAMPLE-EXT-0001',
    ...(lastDocumentId === undefined ? {} : { lastDocumentId }),
  });
  all.push(...page.documents);
  if (page.lastDocuments || page.documents.length === 0) break;
  lastDocumentId = page.documents.at(-1)?.documentId;
}
```

A search with no match returns `documents: []`. One invoice number can match several documents:
a resend creates a new document, so the old one (for example rejected) and the new one (for example
delivered) both come back, in server order
([D-TT-RESEND-NEW-DOCUMENT](../drift.md#d-tt-resend-new-document)). To get the current state of the
invoice, use `latestDocument`: it picks the document with the latest `lastChange`, and falls back to
the last one in server order when a time is missing. Reading `documents[0]` would report the old,
rejected attempt.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { latestDocument, trackedDocument } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const page = await client.tracking.search({ invoiceNumber: '900001' });
const latest = latestDocument(page.documents);
console.log(latest === undefined ? 'not found' : trackedDocument(latest).outcome);
```

## Raw answers contain recipient data

`tracking.search` and `tracking.history` return the vendor answer as received, including fields
added later. Channel statuses, status comments and history messages are free text and can hold
recipient names or addresses ([ADR 0039](../adr/0039-tracking-redaction-split.md)). Use the raw
answers for support work; do not log them or show them to other users.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const history = await client.tracking.history('00000000-0000-4000-8000-000000000001');
for (const channel of history.channels ?? []) {
  for (const d of channel.deliveryDocuments ?? []) {
    // statusHistory messages are free text: keep them out of logs
    console.log(channel.channelName, d.statusHistory?.length ?? 0);
  }
}
```

## The outcome helper

`trackedDocument(raw)` reduces a raw document to an outcome and copies only an allow-list of fields:
`documentId`, and per channel `channelId`, `channelName`, `status` and `outcome`. A status is kept
only when it is a known name or a single word; anything else (possibly free text) becomes
`'other'`. Comments and history messages never appear. Its output is safe to log and display.

```ts
import type { TrackedDocumentRaw } from '@dnmitev/stralfors-sdk';
import { channelOutcome, trackedDocument } from '@dnmitev/stralfors-sdk/helpers';

declare const raw: TrackedDocumentRaw;

const doc = trackedDocument(raw);
console.log(doc.outcome); // 'delivered' | 'in_progress' | 'refused' | 'failed' | 'unknown'
for (const c of doc.channels) console.log(c.channelName, c.status, c.outcome);

console.log(channelOutcome('Delivered')); // classify a single status
```

How outcomes are decided:

- The **last** channel decides the document outcome: with fallback, an earlier channel can be
  refused while a later one delivered ([D-TT-FALLBACK-LAST-WINS](../drift.md#d-tt-fallback-last-wins)).
  No channels means `unknown`.
- Statuses are matched ignoring case and whitespace; families such as print production and sign
  order are grouped by prefix; unknown names are `unknown`
  ([D-TT-STATUS-VOCABULARIES](../drift.md#d-tt-status-vocabularies)).
- Paper has no delivered state: a printed document stays `in_progress`
  ([D-TT-PAPER-INVISIBLE](../drift.md#d-tt-paper-invisible)).
- Tracking channel names are their own vocabulary and do not match API Omni channel names; the SDK
  passes them through unchanged ([D-TT-CHANNEL-NAMES](../drift.md#d-tt-channel-names)).
