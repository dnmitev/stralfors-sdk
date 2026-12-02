import { describe, expectTypeOf, it } from 'vitest';
import {
  type ExtendedLookupRead,
  type ExtendedLookupRequest,
  type LookupChannel,
  type LookupRead,
  type LookupRequest,
  type LookupStarted,
  type StralforsClient,
} from '../../src/index.js';
import { mapExtendedLookup, mapLookup, waitForLookup, type ExtendedLookupResult, type LookupChannelResult } from '../../src/helpers.js';

declare const client: StralforsClient;
declare const read: LookupRead;
declare const extRead: ExtendedLookupRead;

const exhaustive = (r: LookupRead): number => {
  switch (r.state) {
    case 'done':
      return r.results.length;
    case 'pending':
      return 0;
    default:
      return r satisfies never;
  }
};
const exhaustiveExt = (r: ExtendedLookupRead): number => {
  switch (r.state) {
    case 'done':
      return r.candidates.length + r.channelErrors.length;
    case 'pending':
      return 0;
    default:
      return r satisfies never;
  }
};

describe('Channel Lookup types', () => {
  it('FR-030: imported types are not any', () => {
    expectTypeOf<LookupRequest>().not.toBeAny();
    expectTypeOf<LookupStarted>().not.toBeAny();
    expectTypeOf<LookupRead>().not.toBeAny();
    expectTypeOf<ExtendedLookupRequest>().not.toBeAny();
    expectTypeOf<ExtendedLookupRead>().not.toBeAny();
    expectTypeOf<LookupChannelResult>().not.toBeAny();
    expectTypeOf<ExtendedLookupResult>().not.toBeAny();
    expectTypeOf(mapLookup).not.toBeAny();
    expectTypeOf(mapExtendedLookup).not.toBeAny();
    expectTypeOf(waitForLookup).not.toBeAny();
  });

  it('FR-017: start and read operations resolve to their documented types', () => {
    expectTypeOf(client.lookup.start).parameter(0).toEqualTypeOf<LookupRequest>();
    expectTypeOf(client.lookup.start).returns.resolves.toEqualTypeOf<LookupStarted>();
    expectTypeOf(client.lookup.read).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(client.lookup.read).returns.resolves.toEqualTypeOf<LookupRead>();
    expectTypeOf(client.lookup.startExtended).parameter(0).toEqualTypeOf<ExtendedLookupRequest>();
    expectTypeOf(client.lookup.startExtended).returns.resolves.toEqualTypeOf<LookupStarted>();
    expectTypeOf(client.lookup.readExtended).returns.resolves.toEqualTypeOf<ExtendedLookupRead>();
    expectTypeOf<LookupStarted['correlationId']>().toEqualTypeOf<string>();
  });

  it('FR-031: read results are a closed union of done and pending', () => {
    expectTypeOf<LookupRead['state']>().toEqualTypeOf<'done' | 'pending'>();
    expectTypeOf<ExtendedLookupRead['state']>().toEqualTypeOf<'done' | 'pending'>();
    expectTypeOf<Extract<LookupRead, { state: 'pending' }>>().toEqualTypeOf<{ state: 'pending' }>();
    expectTypeOf<Extract<ExtendedLookupRead, { state: 'pending' }>>().toEqualTypeOf<{ state: 'pending' }>();
    expectTypeOf(exhaustive).returns.toEqualTypeOf<number>();
    expectTypeOf(exhaustiveExt).returns.toEqualTypeOf<number>();
  });

  it('FR-031: results are only reachable after narrowing to done', () => {
    expectTypeOf(read).not.toHaveProperty('results');
    // @ts-expect-error pending has no results
    void read.results;
    // @ts-expect-error pending has no candidates
    void extRead.candidates;
    if (read.state === 'done') expectTypeOf(read.results[0]!.matchedCandidates).toEqualTypeOf<string[]>();
  });

  it('FR-031: a misspelt state literal does not compile', () => {
    expectTypeOf(read.state).toEqualTypeOf<'done' | 'pending'>();
    // @ts-expect-error 'ready' is not a state
    if (read.state === 'ready') void read;
  });

  it('FR-018: lookup channels are the closed LookupChannel set', () => {
    expectTypeOf<LookupRequest['channels']>().toEqualTypeOf<LookupChannel[]>();
    // @ts-expect-error unknown channel
    const bad: LookupRequest = { channels: ['Digipost'], candidates: ['190000000001'] };
    void bad;
  });

  it('FR-018: an extended candidate with an unknown recipient key does not compile', () => {
    expectTypeOf<{ referenceId: 'ref-1'; postalRecipient: {} }>().not.toExtend<ExtendedLookupRequest['candidates'][number]>();
    // @ts-expect-error unknown recipient key
    const bad: ExtendedLookupRequest = { candidates: [{ referenceId: 'ref-1', postalRecipient: {} }] };
    void bad;
  });

  it('FR-019: mapping helpers take done answers only', () => {
    expectTypeOf(mapLookup).parameter(1).toEqualTypeOf<Extract<LookupRead, { state: 'done' }>>();
    expectTypeOf(mapLookup).returns.toEqualTypeOf<{ results: LookupChannelResult[]; unrecognised: number }>();
    expectTypeOf(mapExtendedLookup).parameter(1).toEqualTypeOf<Extract<ExtendedLookupRead, { state: 'done' }>>();
    expectTypeOf(mapExtendedLookup).returns.toEqualTypeOf<ExtendedLookupResult>();
    // @ts-expect-error a pending read cannot be mapped
    mapLookup([], read);
    // @ts-expect-error a pending read cannot be mapped
    mapExtendedLookup(undefined, extRead);
  });

  it('FR-019: a channel result narrows to booleans or a closed failure reason', () => {
    const r = {} as LookupChannelResult;
    expectTypeOf(r.channel).not.toBeAny();
    if ('failed' in r) expectTypeOf(r.reason).toEqualTypeOf<'not_configured' | 'error'>();
    else expectTypeOf(r.available).toEqualTypeOf<boolean[]>();
  });

  it('FR-017: waitForLookup keeps the read type it was given', () => {
    expectTypeOf(waitForLookup((o) => client.lookup.read('x', o))).toEqualTypeOf<Promise<LookupRead>>();
    expectTypeOf(waitForLookup((o) => client.lookup.readExtended('x', o))).toEqualTypeOf<Promise<ExtendedLookupRead>>();
  });

  it('FR-036: plain lookup start optionally takes sub-customers', () => {
    expectTypeOf<LookupRequest['subCustomers']>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<{ channels: ['Kivra']; candidates: ['190000000001'] }>().toExtend<LookupRequest>();
  });

  it('FR-036: a done plain lookup read optionally names the sub-customer like the customer', () => {
    type Done = Extract<LookupRead, { state: 'done' }>;
    expectTypeOf<Done>().toHaveProperty('subCustomerId');
    expectTypeOf<Done['subCustomerId']>().toEqualTypeOf<Done['customerId']>();
    expectTypeOf<{ state: 'done'; results: [] }>().toExtend<LookupRead>();
  });
});
