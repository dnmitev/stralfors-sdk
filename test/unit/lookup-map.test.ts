// Lookup mapping helpers (Story 5 #1, #2, #6, FR-019; D-LOOKUP-MATCHED-ONLY, D-LOOKUP-NOT-CONFIGURED).
// Outputs carry booleans, channel names, reference ids and fixed reasons only, never vendor text.
import { describe, expect, it } from 'vitest';
import { mapExtendedLookup, mapLookup } from '../../src/helpers.ts';

const NOT_CONFIGURED = 'User configuration is missing for this channel.';
const OTHER = 'Upstream channel provider failed for request 0000.';
type Done = Parameters<typeof mapLookup>[1];
type ExtDone = Parameters<typeof mapExtendedLookup>[1];
type Result = Done['results'][number];
const done = (...results: Result[]): Done => ({ state: 'done', results });
const kivra = (matchedCandidates: string[], error: string | null = ''): Result => ({ channel: 'Kivra', matchedCandidates, error });

const A = '190000000001';
const B = '190000000002';
const C = '190000000003';

describe('mapLookup (FR-019)', () => {
  it('Story 5 #1, D-LOOKUP-MATCHED-ONLY: matched-only answer -> one boolean per input candidate, in input order', () => {
    expect(mapLookup([A, B, C], done(kivra([C, A])))).toEqual({ results: [{ channel: 'Kivra', available: [true, false, true] }], unrecognised: 0 });
  });

  it('Story 5 #1: no matches -> every candidate not available', () => {
    expect(mapLookup([A, B], done(kivra([]))).results).toEqual([{ channel: 'Kivra', available: [false, false] }]);
  });

  it.each([
    ['dashes', '19000000-0001', '190000000001'],
    ['spaces', '1900 0000 0001', '190000000001'],
    ['letter case', 'se5560000001', 'SE5560000001'],
  ])('Story 5 #1: candidates match spelling-insensitively (%s)', (_label, input, answered) => {
    expect(mapLookup([input, B], done(kivra([answered]))).results).toEqual([{ channel: 'Kivra', available: [true, false] }]);
  });

  it('Story 5 #1: a matched entry that matches no input candidate is counted as unrecognised', () => {
    expect(mapLookup([A], done(kivra([A, '199999999999', '199999999998'])))).toEqual({ results: [{ channel: 'Kivra', available: [true] }], unrecognised: 2 });
  });

  it('Story 5 #1: a punctuation-only candidate is never available; an empty matched entry is unrecognised', () => {
    expect(mapLookup(['---', A], done(kivra(['', A])))).toEqual({ results: [{ channel: 'Kivra', available: [false, true] }], unrecognised: 1 });
  });

  it('Story 5 #2: a whitespace-only error means success', () => {
    expect(mapLookup([A], done(kivra([A], '  '))).results).toEqual([{ channel: 'Kivra', available: [true] }]);
  });

  it('Story 5 #2, D-LOOKUP-NOT-CONFIGURED: the not-configured sentence -> failed with reason not_configured', () => {
    const out = mapLookup([A, B], done(kivra([], NOT_CONFIGURED)));
    expect(out.results).toEqual([{ channel: 'Kivra', failed: true, reason: 'not_configured' }]);
  });

  it('Story 5 #2: any other channel error -> failed with reason error', () => {
    expect(mapLookup([A], done(kivra([], OTHER))).results).toEqual([{ channel: 'Kivra', failed: true, reason: 'error' }]);
  });

  it.each([
    ['an empty string', ''],
    ['null', null],
  ])('Story 5 #2: an error of %s means success', (_label, error) => {
    expect(mapLookup([A], done(kivra([A], error))).results).toEqual([{ channel: 'Kivra', available: [true] }]);
  });

  it('FR-019: vendor error sentences never appear in the output', () => {
    const out = mapLookup([A], done(kivra([], NOT_CONFIGURED), { channel: 'Billo', matchedCandidates: [], error: OTHER }));
    const text = JSON.stringify(out);
    expect(text).not.toContain(NOT_CONFIGURED);
    expect(text).not.toContain(OTHER);
  });

  it('Spec independent test: two channels, one not configured -> booleans for one, not_configured for the other', () => {
    const out = mapLookup([A, B, C], done(kivra([B]), { channel: 'eInvoiceB2C', matchedCandidates: [], error: NOT_CONFIGURED }));
    expect(out.results).toEqual([
      { channel: 'Kivra', available: [false, true, false] },
      { channel: 'eInvoiceB2C', failed: true, reason: 'not_configured' },
    ]);
  });
});

const answer = (over: Partial<Omit<ExtDone, 'state'>> = {}): ExtDone => ({
  state: 'done',
  candidates: [
    { referenceId: 'ref-1', availableInChannels: ['Kivra'], notAvailableInChannels: ['Billo'] },
    { referenceId: 'ref-2', availableInChannels: [], notAvailableInChannels: ['Kivra', 'Billo'] },
  ],
  channelErrors: [],
  ...over,
});

describe('mapExtendedLookup (FR-019)', () => {
  it('Story 5 #6: each reference id gets its available and not-available channels', () => {
    expect(mapExtendedLookup(['ref-1', 'ref-2'], answer())).toEqual({
      results: [
        { referenceId: 'ref-1', available: ['Kivra'], notAvailable: ['Billo'] },
        { referenceId: 'ref-2', available: [], notAvailable: ['Kivra', 'Billo'] },
      ],
      failedChannels: [],
    });
  });

  it('Story 5 #6: a reference id the server did not answer is marked missing, in caller order', () => {
    const out = mapExtendedLookup(['ref-3', 'ref-1'], answer());
    expect(out.results).toEqual([
      { referenceId: 'ref-3', available: [], notAvailable: [], missing: true },
      { referenceId: 'ref-1', available: ['Kivra'], notAvailable: ['Billo'] },
    ]);
  });

  it('Story 5 #6: without reference ids -> one entry per answered candidate, none missing', () => {
    const out = mapExtendedLookup(undefined, answer());
    expect(out.results.map((r) => r.referenceId)).toEqual(['ref-1', 'ref-2']);
    expect(out.results.some((r) => 'missing' in r)).toBe(false);
  });

  it('Story 5 #6: a reference id answered twice -> the first answer is used', () => {
    const dup = answer({ candidates: [
      { referenceId: 'ref-1', availableInChannels: ['Kivra'], notAvailableInChannels: [] },
      { referenceId: 'ref-1', availableInChannels: [], notAvailableInChannels: ['Kivra'] },
    ] });
    expect(mapExtendedLookup(['ref-1'], dup).results).toEqual([{ referenceId: 'ref-1', available: ['Kivra'], notAvailable: [] }]);
    expect(mapExtendedLookup(undefined, dup).results).toEqual([{ referenceId: 'ref-1', available: ['Kivra'], notAvailable: [] }]);
  });

  it('Story 5 #6: a channel in channel errors is reported once as failed, not per candidate', () => {
    const out = mapExtendedLookup(['ref-1', 'ref-2'], answer({ channelErrors: [{ channel: 'Billo', error: OTHER }] }));
    expect(out.failedChannels).toEqual([{ channel: 'Billo', reason: 'error' }]);
    expect(out.results).toEqual([
      { referenceId: 'ref-1', available: ['Kivra'], notAvailable: [] },
      { referenceId: 'ref-2', available: [], notAvailable: ['Kivra'] },
    ]);
  });

  it('Story 5 #2, D-LOOKUP-NOT-CONFIGURED: a not-configured channel error -> reason not_configured, no vendor text', () => {
    const out = mapExtendedLookup(['ref-1'], answer({ channelErrors: [{ channel: 'eInvoiceB2C', error: NOT_CONFIGURED }] }));
    expect(out.failedChannels).toEqual([{ channel: 'eInvoiceB2C', reason: 'not_configured' }]);
    expect(JSON.stringify(out)).not.toContain(NOT_CONFIGURED);
  });
});
