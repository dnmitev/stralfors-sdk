// Lookup polling helper (FR-017, Story 5 #5).
import { checkPositive, type CallOptions } from '../config.js';
import { StralforsError } from '../errors/error.js';
import type { ExtendedLookupRead, LookupRead } from '../types/lookup.js';

const OPERATION = 'waitForLookup';
const cancelled = () => new StralforsError('cancelled', { operation: OPERATION });

/** Resolves after `ms`; rejects `cancelled` when `signal` aborts first. */
const sleep = (ms: number, signal: AbortSignal | undefined) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(cancelled());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });

/**
 * Calls `read` until it is done, at most `attempts` times (default 10), `intervalMs` apart (default
 * 1000); returns the last `pending` read at the limit. `signal` goes to every read; an abort rejects
 * with `cancelled`. Pending can also mean an unknown id: start a new lookup if it stays pending.
 */
export async function waitForLookup<R extends LookupRead | ExtendedLookupRead>(
  read: (opts: CallOptions) => Promise<R>,
  o: { attempts?: number; intervalMs?: number; signal?: AbortSignal } = {},
): Promise<R> {
  const { attempts = 10, intervalMs = 1000, signal } = o;
  checkPositive('attempts', attempts, OPERATION);
  checkPositive('intervalMs', intervalMs, OPERATION);
  for (let i = 1; ; i++) {
    if (signal?.aborted) throw cancelled();
    const r = await read(signal ? { signal } : {});
    if (r.state === 'done' || i >= attempts) return r;
    // an abort during the read does not fire the sleep's listener
    if (signal?.aborted) throw cancelled();
    await sleep(intervalMs, signal);
  }
}
