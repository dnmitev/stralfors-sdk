// Property test: no catalog error rendering reveals planted request values, whatever the server fault body
// (constitution V, FR-050, SC-014). Drives the catalog branch of the mapper (existing error properties
// use omni.invoices.send only). Seeded generators from the standard library, as errors.property.test.ts.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { mapHttpError } from '../../src/errors/map.ts';
import { isStralforsError } from '../../src/index.ts';

const SEED = 0x5eed_0050;
const RUNS = 500;
const OPERATIONS = ['catalog.routeForOrganization', 'catalog.routeForAddress'] as const;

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

const planted = ['CANARY-ORG-5560000000', 'canary-address.example.com:0099', 'canary-sender-example', randomUUID()];
const CHARS = ['a', 'Z', '0', ' ', '-', ':', '|', '.', '{', '}', '"', '\\', 'Å', '\n', '\u0000', '😀'];
const text = (r: Rand, max = 12) => Array.from({ length: int(r, max + 1) }, () => pick(r, CHARS)).join('');
/** Free text that often carries a planted value, sometimes next to the ICD phrase that drives `fields`. */
const vendorText = (r: Rand) => {
  const parts = [text(r, 5), r() < 0.7 ? pick(r, planted) : '', r() < 0.3 ? pick(r, ['ICD code not valid', 'icd CODE NOT VALID']) : '', text(r, 5)];
  return parts.join(' ');
};
const KEYS = ['compositeFault', 'faults', 'paramValues', 'faultCode', 'faultMessage', 'message', 'detail', 'title', 'errors', 'error', 'constructor', '__proto__'];
const anyValue = (r: Rand, depth = 0): unknown => {
  const k = int(r, depth > 3 ? 3 : 6);
  if (k === 0) return null;
  if (k === 1) return vendorText(r);
  if (k === 2) return pick(r, [0, 1.5, int(r, 1000), true]);
  if (k === 3) return Array.from({ length: int(r, 4) }, () => anyValue(r, depth + 1));
  return Object.fromEntries(Array.from({ length: int(r, 4) }, () => [r() < 0.15 ? vendorText(r) : pick(r, KEYS), anyValue(r, depth + 1)]));
};
const fault = (r: Rand) => (r() < 0.2 ? anyValue(r) : { faultCode: vendorText(r), faultMessage: vendorText(r), ...(r() < 0.5 ? { paramValues: [{ param: vendorText(r), value: vendorText(r) }] } : {}) });
const compositeBody = (r: Rand) =>
  JSON.stringify({ compositeFault: { faults: Array.from({ length: 1 + int(r, 3) }, () => fault(r)) }, ...(r() < 0.6 ? { message: vendorText(r) } : {}) });
const body = (r: Rand): string => {
  const k = int(r, 5);
  if (k === 0) return vendorText(r);
  if (k === 1) return JSON.stringify(anyValue(r)) ?? '';
  if (k === 2) return JSON.stringify({ compositeFault: { faults: Array.from({ length: int(r, 4) }, () => fault(r)) }, ...(r() < 0.6 ? { message: vendorText(r) } : {}) });
  if (k === 3) return JSON.stringify({ type: 'https://example.com/problem', title: vendorText(r), detail: vendorText(r), status: 400, errors: { [vendorText(r)]: [vendorText(r)] } });
  return JSON.stringify({ compositeFault: { faults: [fault(r)] } }).slice(0, int(r, 120)); // truncated JSON
};
const STATUSES = [400, 400, 400, 401, 403, 404, 409, 429, 500, 502, 503, 200, 302, 0, 999];
const CONTENT_TYPES = ['application/json', 'application/json; charset=utf-8', 'application/problem+json', 'text/plain', 'text/html', ''];
const response = (r: Rand) => ({
  status: pick(r, STATUSES),
  headers: { 'content-type': pick(r, CONTENT_TYPES), ...(r() < 0.3 ? { 'retry-after': pick(r, ['2', '0', 'Sun, 06 Nov 1994 08:49:37 GMT', vendorText(r)]) } : {}) },
  body: body(r),
});

const outputs = (e: Error) => [
  e.message,
  e.stack ?? '',
  String(e),
  JSON.stringify(e),
  JSON.stringify({ ...e }),
  JSON.stringify(Object.assign({}, e)),
  inspect(e, { depth: 10 }),
  inspect({ ...e }, { depth: 10 }),
];

describe('catalog error properties', () => {
  it('FR-050, SC-014: planted request values in arbitrary fault bodies never reach any catalog error rendering', () => {
    runs((r) => {
      const e = mapHttpError(response(r), { operation: pick(r, OPERATIONS) });
      const leaked = outputs(e).flatMap((out) => planted.filter((p) => out.includes(p)));
      expect(leaked).toEqual([]);
    });
  });

  it('FR-049: the catalog branch never throws on arbitrary bodies and always returns an SDK error', () => {
    runs((r) => {
      const res = response(r);
      let e: unknown;
      expect(() => (e = mapHttpError(res, { operation: pick(r, OPERATIONS) }))).not.toThrow();
      expect(isStralforsError(e)).toBe(true);
    });
  });

  it('D-CATALOG-ERROR-SHAPE: a 400 answer on a catalog operation is never validation_failed', () => {
    runs((r) => {
      const e = mapHttpError({ ...response(r), status: 400 }, { operation: pick(r, OPERATIONS) });
      expect(e.kind).not.toBe('validation_failed');
    });
  });

  it('D-CATALOG-ICD-CODE: a 400 compositeFault body gives bad_request with fields [] or [code], whatever its text', () => {
    runs((r) => {
      const e = mapHttpError({ status: 400, headers: { 'content-type': 'application/json' }, body: compositeBody(r) }, { operation: pick(r, OPERATIONS) });
      expect(e.kind).toBe('bad_request');
      const fields = e.kind === 'bad_request' ? e.fields : [];
      expect(['', 'code']).toContain(fields.join(','));
    });
  });
});
