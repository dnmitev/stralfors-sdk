import { describe, expectTypeOf, it } from 'vitest';
import { type DocumentHistory, type StralforsClient, type TrackedChannelRaw, type TrackedDocumentRaw, type TrackPage, type TrackQuery } from '../../src/index.js';
import { channelOutcome, latestDocument, trackedDocument, type Outcome, type TrackedDocument } from '../../src/helpers.js';

declare const client: StralforsClient;

describe('Track & Trace types', () => {
  it('FR-030: imported types are not any', () => {
    expectTypeOf<TrackQuery>().not.toBeAny();
    expectTypeOf<TrackPage>().not.toBeAny();
    expectTypeOf<TrackedDocumentRaw>().not.toBeAny();
    expectTypeOf<DocumentHistory>().not.toBeAny();
    expectTypeOf<Outcome>().not.toBeAny();
    expectTypeOf<TrackedDocument>().not.toBeAny();
    expectTypeOf(channelOutcome).not.toBeAny();
    expectTypeOf(trackedDocument).not.toBeAny();
  });

  it('FR-021: search and history resolve to their documented types', () => {
    expectTypeOf(client.tracking.search).parameter(0).toEqualTypeOf<TrackQuery>();
    expectTypeOf(client.tracking.search).returns.resolves.toEqualTypeOf<TrackPage>();
    expectTypeOf(client.tracking.history).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(client.tracking.history).returns.resolves.toEqualTypeOf<DocumentHistory>();
    expectTypeOf<TrackPage['documents']>().toEqualTypeOf<TrackedDocumentRaw[]>();
    expectTypeOf<TrackPage['lastDocuments']>().toEqualTypeOf<boolean>();
  });

  it('FR-031: a query with exactly one key compiles, with optional paging and channel filter', () => {
    expectTypeOf({ invoiceNumber: 'INV-1' }).toExtend<TrackQuery>();
    expectTypeOf({ extDocumentId: 'ext-1' }).toExtend<TrackQuery>();
    expectTypeOf({ documentId: 'doc-1', lastDocumentId: 'doc-0', channelId: 9 }).toExtend<TrackQuery>();
  });

  it('FR-031: a query with zero keys does not compile', () => {
    expectTypeOf({}).not.toExtend<TrackQuery>();
    expectTypeOf({ lastDocumentId: 'doc-0', channelId: 9 }).not.toExtend<TrackQuery>();
    // @ts-expect-error no search key
    const none: TrackQuery = { channelId: 9 };
    void none;
  });

  it('FR-031: a query with several keys does not compile', () => {
    expectTypeOf({ invoiceNumber: 'INV-1', extDocumentId: 'ext-1' }).not.toExtend<TrackQuery>();
    expectTypeOf({ invoiceNumber: 'INV-1', documentId: 'doc-1' }).not.toExtend<TrackQuery>();
    expectTypeOf({ extDocumentId: 'ext-1', documentId: 'doc-1' }).not.toExtend<TrackQuery>();
    // @ts-expect-error two search keys
    const two: TrackQuery = { invoiceNumber: 'INV-1', documentId: 'doc-1' };
    // @ts-expect-error three search keys
    void client.tracking.search({ invoiceNumber: 'INV-1', extDocumentId: 'ext-1', documentId: 'doc-1' });
    void two;
  });

  it('FR-022: outcomes are the closed set; the helper builds the documented shape', () => {
    expectTypeOf<Outcome>().toEqualTypeOf<'delivered' | 'in_progress' | 'refused' | 'failed' | 'unknown'>();
    expectTypeOf(channelOutcome).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(channelOutcome).returns.toEqualTypeOf<Outcome>();
    expectTypeOf(trackedDocument).parameter(0).toEqualTypeOf<TrackedDocumentRaw>();
    expectTypeOf(trackedDocument).returns.toEqualTypeOf<TrackedDocument>();
    expectTypeOf<TrackedDocument['outcome']>().toEqualTypeOf<Outcome>();
    expectTypeOf<TrackedDocument['channels'][number]['outcome']>().toEqualTypeOf<Outcome>();
  });

  it('FR-043: raw tracking fields are typed and latestDocument has exact types', () => {
    expectTypeOf<TrackedDocumentRaw['lastChange']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<TrackedDocumentRaw['fileId']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<TrackedDocumentRaw['documentKeyId']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<TrackedChannelRaw['deliveryTime']>().toEqualTypeOf<string | null | undefined>();
    expectTypeOf<TrackedChannelRaw['pages']>().toEqualTypeOf<number | undefined>();
    expectTypeOf(latestDocument).parameter(0).toEqualTypeOf<readonly TrackedDocumentRaw[]>();
    expectTypeOf(latestDocument).returns.toEqualTypeOf<TrackedDocumentRaw | undefined>();
  });
});
