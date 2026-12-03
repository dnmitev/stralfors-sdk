// waitForLookup polling helper (FR-017, Story 5 #5): defaults 10 attempts, 1 s apart; honours abort;
// returns pending once the limit is reached. Fake timers only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallOptions } from '../../src/index.ts';
import { waitForLookup } from '../../src/helpers.ts';
import { narrow } from '../helpers/kinds.ts';

type Read = { state: 'pending' } | { state: 'done'; results: never[] };
const PENDING: Read = { state: 'pending' };
const DONE: Read = { state: 'done', results: [] };

/** A read that answers pending `n` times, then done. */
const readAfter = (n: number) => vi.fn<(o: CallOptions) => Promise<Read>>(async () => (n-- > 0 ? PENDING : DONE));
const settled = <T>(p: Promise<T>) => {
  const s: { done: boolean; value?: T; error?: unknown } = { done: false };
  p.then((value) => Object.assign(s, { done: true, value }), (error: unknown) => Object.assign(s, { done: true, error }));
  return s;
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('waitForLookup (FR-017)', () => {
  it('FR-017: a done first read resolves at once with one call', async () => {
    const read = readAfter(0);
    await expect(waitForLookup(read)).resolves.toEqual(DONE);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('Story 5 #5: pending reads are repeated 1 s apart by default until done', async () => {
    const read = readAfter(2);
    const s = settled(waitForLookup(read));
    await vi.advanceTimersByTimeAsync(999);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(read).toHaveBeenCalledTimes(3);
    expect(s).toEqual({ done: true, value: DONE });
  });

  it('Story 5 #5: by default stops after 10 attempts and returns pending', async () => {
    const read = readAfter(Infinity);
    const s = settled(waitForLookup(read));
    await vi.advanceTimersByTimeAsync(8_999);
    expect(read).toHaveBeenCalledTimes(9);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s).toEqual({ done: true, value: PENDING });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(read).toHaveBeenCalledTimes(10);
  });

  it('FR-017: caller-set attempts and interval are honoured', async () => {
    const read = readAfter(Infinity);
    const s = settled(waitForLookup(read, { attempts: 3, intervalMs: 50 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(s).toEqual({ done: true, value: PENDING });
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('FR-017: the caller signal is passed to every read', async () => {
    const read = readAfter(1);
    const signal = new AbortController().signal;
    const s = settled(waitForLookup(read, { signal }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.done).toBe(true);
    expect(read.mock.calls.map(([o]) => o.signal)).toEqual([signal, signal]);
  });

  it('FR-017: an abort between attempts rejects with cancelled and stops polling', async () => {
    const read = readAfter(Infinity);
    const ac = new AbortController();
    const s = settled(waitForLookup(read, { signal: ac.signal }));
    await vi.advanceTimersByTimeAsync(500);
    ac.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.done).toBe(true);
    expect(narrow(s.error, 'cancelled').operation).toBe('waitForLookup');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('FR-017: an already aborted signal rejects with cancelled without reading', async () => {
    const read = readAfter(0);
    const ac = new AbortController();
    ac.abort();
    narrow(await waitForLookup(read, { signal: ac.signal }).catch((e: unknown) => e), 'cancelled');
    expect(read).not.toHaveBeenCalled();
  });

  it('FR-017: an abort while a read is in flight rejects at once, not after the interval', async () => {
    const ac = new AbortController();
    const read = vi.fn<(o: CallOptions) => Promise<Read>>(async () => {
      ac.abort();
      return PENDING;
    });
    const s = settled(waitForLookup(read, { signal: ac.signal }));
    await vi.advanceTimersByTimeAsync(0);
    expect(s.done).toBe(true);
    narrow(s.error, 'cancelled');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['attempts', 0], ['attempts', -1], ['attempts', Number.NaN], ['attempts', Infinity], ['attempts', '1'],
    ['intervalMs', 0], ['intervalMs', -1], ['intervalMs', Number.NaN], ['intervalMs', Infinity], ['intervalMs', '1'],
  ])('FR-017: %s of %s -> config naming the field, no read', async (field, value) => {
    const read = readAfter(0);
    const e = narrow(await waitForLookup(read, { [field]: value } as never).catch((x: unknown) => x), 'config');
    expect(e.field).toBe(field);
    expect(read).not.toHaveBeenCalled();
  });

  it('FR-017: a failing read rejects with its error and stops polling', async () => {
    const boom = new Error('read failed');
    const read = vi.fn<(o: CallOptions) => Promise<Read>>(async () => {
      throw boom;
    });
    await expect(waitForLookup(read)).rejects.toBe(boom);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
