// Property tests for the catalog checks and response schema (constitution V, SC-013).
// Seeded generators from the standard library, as errors.property.test.ts; a failing case prints its seed and run index.
import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { checkOrganizationQuery } from '../../src/catalog/checks.ts';
import { routeSelectionSchema } from '../../src/schemas/catalog.ts';
import { CATALOG_DIRECTORIES, isStralforsError } from '../../src/index.ts';

const SEED = 0x5eed_0030;
const RUNS = 500;
const OP = 'catalog.routeForOrganization';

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

const CHARS = ['a', 'Z', '0', '7', ' ', '-', ',', '\n', '\u0000', 'Å', '😀', '"'];
const text = (r: Rand, max = 10) => Array.from({ length: int(r, max + 1) }, () => pick(r, CHARS)).join('');
const digits = (r: Rand, n: number) => Array.from({ length: n }, () => int(r, 10)).join('');
const anyValue = (r: Rand, depth = 0): unknown => {
  const k = int(r, depth > 3 ? 4 : 7);
  if (k === 0) return null;
  if (k === 1) return text(r);
  if (k === 2) return pick(r, [0, -1, 1.5, 1e21, int(r, 1000), Number.NaN]);
  if (k === 3) return r() < 0.5 ? true : undefined;
  if (k === 4) return Array.from({ length: int(r, 4) }, () => anyValue(r, depth + 1));
  if (k === 5) return pick(r, [...CATALOG_DIRECTORIES, 'INVOICE', 'NOPE']);
  return Object.fromEntries(Array.from({ length: int(r, 4) }, () => [pick(r, ['code', 'organizationNumber', 'address', 'directories', 'directoryOrder', 'documentTypes', 'sender', 'constructor', '__proto__', text(r, 4)]), anyValue(r, depth + 1)]));
};
const list = (r: Rand, pool: readonly string[]) => Array.from({ length: int(r, 5) }, () => pick(r, pool));
const nonBlank = (r: Rand) => `n${text(r)}`;

describe('checkOrganizationQuery properties', () => {
  it('SC-013: arbitrary input never throws anything but request_invalid', () => {
    runs((r) => {
      let caught: unknown;
      try {
        checkOrganizationQuery(r() < 0.3 ? anyValue(r) : { code: anyValue(r), organizationNumber: anyValue(r), directories: anyValue(r), directoryOrder: anyValue(r), documentTypes: anyValue(r), sender: anyValue(r) }, OP);
      } catch (e) {
        caught = e;
      }
      if (caught !== undefined) {
        expect(isStralforsError(caught)).toBe(true);
        expect((caught as { kind: string }).kind).toBe('request_invalid');
      }
    });
  });

  it('FR-047, D-CATALOG-ICD-CODE: a four-digit code with valid lists and a non-blank identifier is never rejected', () => {
    runs((r) => {
      const q = {
        code: digits(r, 4),
        organizationNumber: nonBlank(r),
        ...(r() < 0.7 ? { directories: list(r, CATALOG_DIRECTORIES) } : {}),
        ...(r() < 0.7 ? { directoryOrder: list(r, CATALOG_DIRECTORIES) } : {}),
        ...(r() < 0.7 ? { documentTypes: list(r, ['INVOICE']) } : {}),
        ...(r() < 0.5 ? { sender: anyValue(r), tenantId: anyValue(r) } : {}),
      };
      expect(() => checkOrganizationQuery(q, OP)).not.toThrow();
    });
  });

  it('FR-047, D-CATALOG-ICD-CODE: a code that is not exactly four digits is always rejected naming code', () => {
    runs((r) => {
      const code = pick(r, [digits(r, int(r, 4)), digits(r, 5 + int(r, 6)), `${pick(r, [' ', '\n', 'x'])}${digits(r, 4)}`, `${digits(r, 4)}${pick(r, [' ', '\n', 'x'])}`]);
      let caught: unknown;
      try {
        checkOrganizationQuery({ code, organizationNumber: nonBlank(r) }, OP);
      } catch (e) {
        caught = e;
      }
      expect((caught as { fields?: string[] } | undefined)?.fields).toEqual(['code']);
    });
  });

  it('constitution V: planted identifiers never appear in a thrown error rendering', () => {
    runs((r) => {
      const planted = [`org-${randomUUID()}`, `addr-${randomUUID()}`, `code-${randomUUID()}`, `sender-${randomUUID()}`];
      const q = {
        code: r() < 0.5 ? planted[2] : '0007',
        organizationNumber: r() < 0.5 ? planted[0] : 12345,
        address: r() < 0.5 ? planted[1] : undefined,
        directories: r() < 0.5 ? [planted[2]] : [],
        directoryOrder: r() < 0.5 ? [planted[3]] : [],
        sender: planted[3],
      };
      let e: unknown;
      try {
        checkOrganizationQuery(q, OP);
      } catch (x) {
        e = x;
      }
      if (e === undefined) return;
      const err = e as Error;
      const outputs = [err.message, JSON.stringify(err), JSON.stringify({ ...err }), inspect(err, { depth: 10 }), inspect({ ...err }, { depth: 10 })];
      expect(outputs.flatMap((o) => planted.filter((p) => o.includes(p)))).toEqual([]);
    });
  });
});

describe('routeSelectionSchema properties', () => {
  it('FR-048: the schema never throws on arbitrary JSON values and returns a selection or a failure', () => {
    runs((r) => {
      const v = r() < 0.5 ? anyValue(r) : { preferredRoute: anyValue(r), routes: anyValue(r), error: anyValue(r) };
      let result: ReturnType<typeof routeSelectionSchema.safeParse> | undefined;
      expect(() => (result = routeSelectionSchema.safeParse(v))).not.toThrow();
      if (result!.success) expect(Array.isArray(result!.data.routes)).toBe(true);
      else expect(result!.error.issues.length).toBeGreaterThan(0);
    });
  });
});
