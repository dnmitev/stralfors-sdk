// Property tests for HTTP error mapping (FR-041 part b, SC-004).
// Seeded generators from the standard library keep runs reproducible without a new dependency;
// a failing case prints its seed and run index.
import { randomInt, randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { mapHttpError } from '../../src/errors/map.ts';
import { isStralforsError } from '../../src/index.ts';

const SEED = 0x5eed_0010;
const RUNS = 500;

/** mulberry32: small deterministic PRNG. */
const prng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
type Rand = ReturnType<typeof prng>;
const int = (r: Rand, n: number) => Math.floor(r() * n);
const pick = <T>(r: Rand, xs: readonly T[]): T => xs[int(r, xs.length)]!;

const runs = (body: (r: Rand, i: number) => void) => {
  const r = prng(SEED);
  for (let i = 0; i < RUNS; i++) {
    try {
      body(r, i);
    } catch (e) {
      throw new Error(`seed ${SEED}, run ${i}: ${(e as Error).message}`, { cause: e });
    }
  }
};

// Planted identity values (SC-004); fresh synthetic values per test run.
const planted = [
  `client-${randomUUID().slice(0, 8)}`,
  randomUUID(),
  randomUUID(),
  randomUUID().toUpperCase(),
  `19${String(randomInt(1e9)).padStart(10, '0')}`,
];

const CHARS = ['a', 'Z', '0', ' ', '-', ':', '#', '|', '$', '.', '{', '}', '"', '\\', 'Å', '\n', '\u0000', '😀'];
const text = (r: Rand, max = 16) => Array.from({ length: int(r, max + 1) }, () => pick(r, CHARS)).join('');
/** Free text that may carry a planted id when `plant` is set. */
const vendorText = (r: Rand, plant: boolean) => (plant && r() < 0.6 ? `${text(r, 6)} ${pick(r, planted)} ${text(r, 6)}` : text(r));

const KEYS = ['compositeFault', 'faults', 'paramValues', 'faultCode', 'faultMessage', 'title', 'detail', 'status', 'type', 'errors', 'message', 'instance', 'dto', 'constructor', '__proto__'];

/** Arbitrary JSON-like value. Planted ids go only into values the mapper keeps raw (non-enumerable). */
const anyValue = (r: Rand, plant: boolean, depth = 0): unknown => {
  const k = int(r, depth > 3 ? 4 : 6);
  if (k === 0) return null;
  if (k === 1) return vendorText(r, plant);
  if (k === 2) return pick(r, [0, -1, 1.5, 1e21, int(r, 1000)]);
  if (k === 3) return r() < 0.5;
  if (k === 4) return Array.from({ length: int(r, 4) }, () => anyValue(r, plant, depth + 1));
  return Object.fromEntries(Array.from({ length: int(r, 4) }, () => [pick(r, [...KEYS, text(r, 4)]), anyValue(r, plant, depth + 1)]));
};

// The mapper exposes a fault's `param` path and its criteria, a problem-details `errors` key and
// `traceId` by design (contracts/errors.md); vendor identity text arrives after the engine
// exception marker, which the mapper removes.
const paramValue = (r: Rand, plant: boolean) =>
  r() < 0.2
    ? anyValue(r, plant)
    : {
        param: pick(r, ['#1:documentHeader.timeStamp', '#2:Kivra:documentHeader.sTT.externalDocId', 'documentHeader', text(r)]),
        value: r() < 0.5 ? `Required | Unexpected error occurred ${vendorText(r, plant)}` : pick(r, ['Required', 'Max length 140', '']),
        ...(r() < 0.3 ? { extra: anyValue(r, plant) } : {}),
      };
const compositeFault = (r: Rand, plant: boolean) => ({
  compositeFault: {
    faults: Array.from({ length: int(r, 3) }, () =>
      r() < 0.2 ? anyValue(r, plant) : { faultCode: '', faultMessage: vendorText(r, plant), paramValues: r() < 0.2 ? anyValue(r, plant) : Array.from({ length: int(r, 3) }, () => paramValue(r, plant)) },
    ),
  },
});
const problemDetails = (r: Rand, plant: boolean) => ({
  type: 'https://example.com/problem',
  title: vendorText(r, plant),
  detail: vendorText(r, plant),
  status: 400,
  ...(r() < 0.5 ? { traceId: `00-${text(r, 8)}-01` } : {}),
  errors: r() < 0.2 ? anyValue(r, plant) : { [pick(r, ['$.documentHeader.timeStamp', 'dto', '$.invoice'])]: [vendorText(r, plant)] },
});

const body = (r: Rand, plant: boolean): string => {
  const k = int(r, 6);
  if (k === 0) return vendorText(r, plant);
  if (k === 1) return JSON.stringify(anyValue(r, plant)) ?? '';
  if (k === 2) return JSON.stringify(compositeFault(r, plant));
  if (k === 3) return JSON.stringify(problemDetails(r, plant));
  if (k === 4) return JSON.stringify(compositeFault(r, plant)).slice(0, int(r, 40)); // truncated JSON
  return pick(r, ['', 'null', '[]', '"x"', '0', '{']);
};
const STATUSES = [0, 100, 200, 204, 302, 400, 401, 403, 404, 409, 413, 429, 499, 500, 502, 503, 599, 600, 999, -1, 1.5, Number.NaN];
const CONTENT_TYPES = ['application/json', 'application/json; charset=utf-8', 'application/problem+json', 'text/plain', 'text/html', '', 'application/xml'];
const headers = (r: Rand): Record<string, string | string[] | undefined> => ({
  ...(r() < 0.8 ? { 'content-type': r() < 0.9 ? pick(r, CONTENT_TYPES) : text(r) } : {}),
  ...(r() < 0.4 ? { 'retry-after': pick(r, ['2', '0', '-1', '1e3', 'Sun, 06 Nov 1994 08:49:37 GMT', text(r), ['1', '2'], undefined]) } : {}),
});
const response = (r: Rand, plant: boolean) => ({ status: r() < 0.8 ? pick(r, STATUSES) : int(r, 1000), headers: headers(r), body: body(r, plant) });

const outputs = (e: Error) => [
  e.message,
  JSON.stringify(e),
  JSON.stringify({ ...e }),
  inspect(e, { depth: 10 }),
  inspect({ ...e }, { depth: 10 }),
];

describe('mapHttpError properties', () => {
  it('FR-041 part b: mapHttpError never throws on arbitrary status, content type and body, and returns an SDK error', () => {
    runs((r) => {
      const res = response(r, false);
      let e: unknown;
      expect(() => (e = mapHttpError(res, { operation: 'omni.invoices.send' }))).not.toThrow();
      expect(isStralforsError(e)).toBe(true);
    });
  });

  it('SC-004: planted ids in arbitrary error responses never reach message, JSON or inspect output', () => {
    runs((r) => {
      const e = mapHttpError(response(r, true), { operation: 'omni.invoices.send', actionId: pick(r, planted) });
      const leaked = outputs(e).flatMap((out) => planted.filter((id) => out.includes(id)));
      expect(leaked).toEqual([]);
    });
  });
});
