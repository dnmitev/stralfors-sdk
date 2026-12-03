// Tracking outcome helpers (Story 6 #3, #4, #6, #7, FR-022, FR-023; D-TT-STATUS-VOCABULARIES,
// D-TT-FALLBACK-LAST-WINS, D-TT-CHANNEL-NAMES). Output is built from an allow-list only.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TRACKING_STATUSES } from '../../src/index.ts';
import { channelOutcome, latestDocument, trackedDocument } from '../../src/helpers.ts';

type Raw = Parameters<typeof trackedDocument>[0];
type Outcome = ReturnType<typeof channelOutcome>;

const CLASSES: Record<Exclude<Outcome, 'unknown'>, string[]> = {
  delivered: [
    'Delivered', 'VerifiedDelivered', 'Opened', 'FeedbackReceived',
    'PaymentRegistered', 'PaymentRejected', 'PaymentLinkOpened', 'PaymentCancelled', 'PaymentOpened', 'ApprovedForPayment', 'Paid',
    'SignOrder', 'SignOrderSent',
  ],
  refused: ['Rejected'],
  failed: ['Cancelled', 'Deleted', 'Error', 'FileEmpty', 'ValidationFailed'],
  in_progress: [
    'Registered', 'RegisteredInFile', 'Processing', 'PrintFileCreated', 'ProductionFileCreated',
    'Printing', 'Enveloping', 'EnvelopingDone', 'Reprints', 'PostProcessing',
  ],
};
const ROWS = Object.entries(CLASSES).flatMap(([o, names]) => names.map((n) => [n, o] as [string, Outcome]));

const channel = (status: string, extra: Record<string, unknown> = {}) => ({ channelId: 9, channelName: 'eBrev/WeMail', status, ...extra });
const doc = (channels: unknown[], extra: Record<string, unknown> = {}) => ({ documentId: randomUUID(), channels, ...extra }) as unknown as Raw;

describe('channelOutcome (FR-022, Story 6 #3, D-TT-STATUS-VOCABULARIES)', () => {
  it.each(ROWS)('Story 6 #3: %s -> %s', (status, outcome) => {
    expect(channelOutcome(status)).toBe(outcome);
  });

  it.each(ROWS)('Story 6 #3: %s is classified case-insensitively', (status, outcome) => {
    expect(channelOutcome(status.toLowerCase())).toBe(outcome);
    expect(channelOutcome(status.toUpperCase())).toBe(outcome);
  });

  it.each(ROWS)('Story 6 #3: %s is classified whitespace-insensitively', (status, outcome) => {
    expect(channelOutcome(` \t${status}\n `)).toBe(outcome);
    expect(channelOutcome(status.replace(/(?<=[a-z])(?=[A-Z])/g, ' '))).toBe(outcome);
  });

  it.each([...TRACKING_STATUSES])('FR-037, FR-022: exported status name %s has a known class', (status) => {
    expect(channelOutcome(status)).not.toBe('unknown');
  });

  it.each(['SomethingNew', '', '   ', 'DeliveredLater', 'Deliver', 'RejectedX', 'constructor', '__proto__'])('Story 6 #3: %j -> unknown', (status) => {
    expect(channelOutcome(status)).toBe('unknown');
  });
});

describe('trackedDocument (FR-022, FR-023)', () => {
  it('Story 6 #3, FR-022: an unknown channel status -> unknown with the raw status kept', () => {
    const out = trackedDocument(doc([channel('SomethingNew')]));
    expect(out.channels).toEqual([{ channelId: 9, channelName: 'eBrev/WeMail', status: 'SomethingNew', outcome: 'unknown' }]);
    expect(out.outcome).toBe('unknown');
  });

  it.each([
    ['a name', 'Printing for SYNTHETIC-NAME'],
    ['an email address', 'Sent to x@example.com'],
    ['a date', 'Delivered 2026-01-01'],
    ['65 letters', 'a'.repeat(65)],
    ['70 letters', 'A'.repeat(70)],
    ['digits only', '12345'],
    ['a hyphenated word', 'Not-Delivered'],
  ])('Story 6 #7, FR-022: a free-text status (%s) -> status other, outcome still classified', (_label, status) => {
    const [c] = trackedDocument(doc([channel(status)])).channels;
    expect(c).toStrictEqual({ channelId: 9, channelName: 'eBrev/WeMail', status: 'other', outcome: channelOutcome(status) });
  });

  it.each(['Frobnicated', 'a', 'z'.repeat(64)])('Story 6 #7, FR-022: a single-word unknown status %j is kept', (status) => {
    expect(trackedDocument(doc([channel(status)])).channels[0]).toMatchObject({ status, outcome: 'unknown' });
  });

  it.each(['Delivered', 'delivered', 'VERIFIEDDELIVERED'])(
    'Story 6 #7, FR-022: a known status name %j is kept as received',
    (status) => {
      const [c] = trackedDocument(doc([channel(status)])).channels;
      expect(c!.status).toBe(status);
      expect(c!.outcome).not.toBe('unknown');
    },
  );

  it.each(['Verified Delivered', ' Rejected\t', 'Production file created'])(
    'Story 6 #7, FR-022, phase-11 R1: a spaced or padded variant %j -> status other, outcome still classified',
    (status) => {
      const [c] = trackedDocument(doc([channel(status)])).channels;
      expect(c!.status).toBe('other');
      expect(c!.outcome).not.toBe('unknown');
    },
  );

  it.each<[string, string[], Outcome]>([
    ['rejected then delivered', ['Rejected', 'Delivered'], 'delivered'],
    ['delivered then rejected', ['Delivered', 'Rejected'], 'refused'],
    ['rejected then printing (D-TT-PAPER-INVISIBLE)', ['Rejected', 'Printing'], 'in_progress'],
    ['rejected then cancelled', ['Rejected', 'Cancelled'], 'failed'],
    ['delivered then unknown', ['Delivered', 'SomethingNew'], 'unknown'],
    ['one channel', ['Opened'], 'delivered'],
  ])('Story 6 #4, D-TT-FALLBACK-LAST-WINS: %s -> the last channel decides (%s)', (_label, statuses, outcome) => {
    const out = trackedDocument(doc(statuses.map((s, i) => ({ ...channel(s), channelId: i + 1 }))));
    expect(out.channels.map((c) => c.outcome)).toEqual(statuses.map((s) => channelOutcome(s)));
    expect(out.outcome).toBe(outcome);
  });

  it('Story 6 #4: a document without channels -> unknown', () => {
    expect(trackedDocument(doc([]))).toMatchObject({ outcome: 'unknown', channels: [] });
  });

  it('Story 6 #6, D-TT-CHANNEL-NAMES: tracking channel names pass through unchanged, never mapped to Omni names', () => {
    const names = ['eBrev/WeMail', 'Kivra', 'E-invoice B2C', 'Print', 'SomeFutureChannel'];
    const out = trackedDocument(doc(names.map((channelName, i) => channel('Delivered', { channelId: i, channelName }))));
    expect(out.channels.map((c) => c.channelName)).toEqual(names);
  });

  it('Story 6 #7: free text in channel status comments never reaches the output', () => {
    const comment = `Delivered to RECIPIENT-CANARY-${randomUUID()}`;
    const out = trackedDocument(doc([channel('Delivered', { statusComments: [{ status: comment, dateTime: '2030-01-02T03:04:05Z', comment }] })]));
    expect(JSON.stringify(out)).not.toContain(comment);
  });

  it('FR-023: output is the allow-list only; recipient and unknown vendor fields are dropped', () => {
    const canaries = Array.from({ length: 4 }, () => `CANARY-${randomUUID()}`);
    const documentId = randomUUID();
    const raw = {
      documentId,
      invoiceNumber: canaries[0],
      receiverName: canaries[1],
      vendorNewField: canaries[2],
      channels: [channel('Rejected', { receiverAddress: canaries[3], vendorChannelField: { nested: canaries[3] } }), channel('Delivered', { channelId: 10 })],
    } as unknown as Raw;
    const out = trackedDocument(raw);
    expect(out).toStrictEqual({
      documentId,
      outcome: 'delivered',
      channels: [
        { channelId: 9, channelName: 'eBrev/WeMail', status: 'Rejected', outcome: 'refused' },
        { channelId: 10, channelName: 'eBrev/WeMail', status: 'Delivered', outcome: 'delivered' },
      ],
    });
    for (const c of canaries) expect(JSON.stringify(out)).not.toContain(c);
  });
});

const kept = (status: string) => trackedDocument(doc([channel(status)])).channels[0]!.status;

describe('status pass-through is exact or single word (T132, FR-022, Story 6 #7)', () => {
  it.each(['Delivered ', ' Delivered', 'Delivered\n', '\tPaid', 'Paid  ', ' Printing '])(
    'T132, FR-022: a padded status %j is not an exact name and not a single word -> other',
    (status) => {
      expect(kept(status)).toBe('other');
    },
  );

  it.each(['Payment Registered', 'payment registered', 'Production file created', 'Registered In File', 'Sign Order'])(
    'T132, FR-022: a multi-word or spaced variant %j of a known name -> other',
    (status) => {
      expect(kept(status)).toBe('other');
    },
  );

  it.each(['Delivered by post', 'Delivered-', 'Delivered2', 'Re-Registered', 'Registered.'])(
    'T132, FR-022: a status %j that only starts or ends like a known name -> other',
    (status) => {
      expect(kept(status)).toBe('other');
    },
  );

  it.each(TRACKING_STATUSES)('T132, FR-022: the exact name %s is kept as received', (status) => {
    expect(kept(status)).toBe(status);
  });

  it.each(['delivered', 'DELIVERED', 'VerifiedDelivered'])('T132, FR-022: the single word %j is kept as received', (status) => {
    expect(kept(status)).toBe(status);
  });
});

describe('latestDocument (FR-043, Story 6 #8, D-TT-RESEND-NEW-DOCUMENT)', () => {
  const at = (lastChange: unknown) => doc([channel('Delivered')], { invoiceNumber: 'INV-2030-0001', lastChange });

  it('FR-043: an empty array -> undefined (D-TT-RESEND-NEW-DOCUMENT)', () => {
    expect(latestDocument([])).toBeUndefined();
  });

  it('FR-043: one document -> that same document (D-TT-RESEND-NEW-DOCUMENT)', () => {
    const only = at(undefined);
    expect(latestDocument([only])).toBe(only);
  });

  it('Story 6 #8: the latest lastChange wins even when it is not last in server order (D-TT-RESEND-NEW-DOCUMENT)', () => {
    const newest = at('2030-01-03T08:00:00');
    const docs = [at('2030-01-01T08:00:00'), newest, at('2030-01-02T08:00:00')];
    expect(latestDocument(docs)).toBe(newest);
  });

  it('Story 6 #8: equal lastChange -> the later one in server order (D-TT-RESEND-NEW-DOCUMENT)', () => {
    const docs = [at('2030-01-02T10:00:00'), at('2030-01-02T10:00:00')];
    expect(latestDocument(docs)).toBe(docs[1]);
    const withOlderLast = [at('2030-01-02T10:00:00'), at('2030-01-02T10:00:00'), at('2030-01-01T10:00:00')];
    expect(latestDocument(withOlderLast)).toBe(withOlderLast[1]);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['unparseable', 'not a date'],
  ])('Story 6 #8: a %s lastChange -> last document in server order (D-TT-RESEND-NEW-DOCUMENT)', (_name, bad) => {
    const docs = [at('2030-01-05T08:00:00'), at(bad), at('2030-01-01T08:00:00')];
    expect(latestDocument(docs)).toBe(docs[2]);
    const badFirst = [at(bad), at('2030-01-05T08:00:00'), at('2030-01-01T08:00:00')];
    expect(latestDocument(badFirst)).toBe(badFirst[2]);
  });

  it('FR-043: fraction digits vary -> .72 is later than .157 (D-TT-RESEND-NEW-DOCUMENT)', () => {
    const later = at('2030-01-02T10:00:11.72');
    expect(latestDocument([later, at('2030-01-02T10:00:11.157')])).toBe(later);
    expect(latestDocument([at('2030-01-02T10:00:11.157'), later])).toBe(later);
  });

  it('Story 6 #8: resend, old document rejected and new one delivered -> delivered (D-TT-RESEND-NEW-DOCUMENT)', () => {
    const oldDoc = doc([channel('Rejected')], { invoiceNumber: 'INV-2030-0002', lastChange: '2030-02-01T09:00:00.5' });
    const newDoc = doc([channel('Delivered')], { invoiceNumber: 'INV-2030-0002', lastChange: '2030-02-02T09:00:00.25' });
    for (const docs of [[oldDoc, newDoc], [newDoc, oldDoc]]) {
      expect(trackedDocument(latestDocument(docs)!).outcome).toBe('delivered');
    }
  });
});
