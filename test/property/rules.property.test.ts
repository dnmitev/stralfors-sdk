// Property tests for the rules parser and the local check (FR-041 part b).
// Seeded generators from the standard library keep runs reproducible without a new dependency;
// a failing case prints its seed and run index.
import { describe, expect, it } from 'vitest';
import { localCheck, parseRules } from '../../src/helpers.ts';
import { CRITERIA, UNKNOWN_CRITERION, rawRule, rulesResponse, type RawRule } from '../helpers/fixtures/rules.ts';

const SEED = 0x5eed_0006;
const RUNS = 300;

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

const CHARS = ['a', 'Z', '0', '9', ' ', '-', '_', '.', ':', '#', ',', '\\', '(', ')', '[', ']', '{', '}', '*', '+', '?', '|', '^', '$', 'Å', 'ö', '\n', '\u0000', '😀'];
const text = (r: Rand, max = 24) => Array.from({ length: int(r, max + 1) }, () => pick(r, CHARS)).join('');
const PREFIXES = [...Object.values(CRITERIA).map((c) => c.split(':')[0]!), 'HasDependencies (AllRequired)', 'ExpectedPattern', 'MaxCount', 'MinValue', 'MaxValue', UNKNOWN_CRITERION];
const criterion = (r: Rand) => (r() < 0.3 ? text(r) : `${pick(r, PREFIXES)}${pick(r, [':', ': ', ''])}${text(r)}`);
const SEGMENTS = ['Document', 'Invoice', 'Letter', 'DocumentHeader', 'PaymentMeans[]', 'Note', 'Id', 'STT', 'a', '', '[]', 'constructor', '__proto__'];
const parameter = (r: Rand) => Array.from({ length: 1 + int(r, 5) }, () => pick(r, SEGMENTS)).join(pick(r, ['.', '.', '.', '..']));

const randomRule = (r: Rand, depth = 0): RawRule =>
  rawRule(text(r, 6), parameter(r), r() < 0.1 ? null : Array.from({ length: int(r, 4) }, () => criterion(r)), {
    tag: r() < 0.5 ? null : text(r, 8),
    expectedPattern: r() < 0.7 ? null : text(r),
    exampleValue: r() < 0.7 ? null : text(r),
    dependencyOperator: pick(r, [null, 'AnyRequired', 'AllRequired', text(r, 6)]),
    dependencies: depth === 0 && r() < 0.3 ? Array.from({ length: int(r, 3) }, () => randomRule(r, 1)) : [],
  });

/** Arbitrary JSON-like value, documents included. */
const anyValue = (r: Rand, depth = 0): unknown => {
  const k = int(r, depth > 3 ? 5 : 7);
  if (k === 0) return null;
  if (k === 1) return text(r);
  if (k === 2) return pick(r, [0, -1, 1.5, 1e21, Number.NaN, Number.POSITIVE_INFINITY, int(r, 1000)]);
  if (k === 3) return r() < 0.5;
  if (k === 4) return undefined;
  if (k === 5) return Array.from({ length: int(r, 4) }, () => anyValue(r, depth + 1));
  return Object.fromEntries(Array.from({ length: int(r, 4) }, () => [pick(r, ['documentHeader', 'invoice', 'letter', 'note', 'paymentMeans', 'id', 'sTT', text(r, 4)]), anyValue(r, depth + 1)]));
};

/** Pattern atoms with a generator of a string each atom matches under JavaScript semantics. */
const ATOMS: readonly (readonly [string, (r: Rand) => string])[] = [
  ['a', () => 'a'],
  ['\\.', () => '.'],
  ['[A-Z]', (r) => String.fromCharCode(65 + int(r, 26))],
  ['[0-9]', (r) => String(int(r, 10))],
  ['\\d', (r) => String(int(r, 10))],
  ['\\w', (r) => pick(r, ['a', 'Z', '5', '_'])],
  ['\\s', () => ' '],
  ['.', (r) => pick(r, ['x', 'Å', '-', ' '])],
  ['(?:ab|cd)', (r) => pick(r, ['ab', 'cd'])],
];
const QUANTS: readonly (readonly [string, (r: Rand) => number])[] = [
  ['', () => 1], ['?', (r) => int(r, 2)], ['*', (r) => int(r, 4)], ['+', (r) => 1 + int(r, 3)], ['{2}', () => 2], ['{1,3}', (r) => 1 + int(r, 3)],
];
const matchingPair = (r: Rand): { pattern: string; value: string } => {
  let pattern = r() < 0.7 ? '^' : '';
  let value = '';
  for (let i = 0, n = 1 + int(r, 5); i < n; i++) {
    const [atom, gen] = pick(r, ATOMS);
    const [q, count] = pick(r, QUANTS);
    pattern += atom + q;
    for (let j = 0, c = count(r); j < c; j++) value += gen(r);
  }
  if (r() < 0.7) pattern += '$';
  return { pattern, value };
};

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

describe('never throws (FR-041 part b)', () => {
  it('FR-041 part b: parseRules never throws on arbitrary rule trees and criterion text', () => {
    runs((r) => {
      const tree = rulesResponse(Array.from({ length: int(r, 6) }, () => randomRule(r)));
      expect(() => parseRules(tree)).not.toThrow();
    });
  });

  it('FR-041 part b: localCheck never throws on arbitrary documents, rules and dates', () => {
    runs((r) => {
      const rules = parseRules(rulesResponse(Array.from({ length: int(r, 6) }, () => randomRule(r))));
      const today = pick(r, [new Date('2026-06-01T00:00:00Z'), new Date(Number.NaN), new Date(0)]);
      expect(() => localCheck(anyValue(r), rules, today)).not.toThrow();
    });
  });
});

describe('never a false rejection (FR-041 part b)', () => {
  it('FR-041 part b: a value matching its compiled pattern -> no finding for that rule', () => {
    runs((r, i) => {
      const { pattern, value } = matchingPair(r);
      expect(new RegExp(pattern).test(value), `generator broke at run ${i}`).toBe(true);
      const rules = parseRules(rulesResponse([rawRule('9800', 'Document.Invoice.Note', [`ExpectedPattern: ${pattern}`])]));
      expect(localCheck({ documentHeader: {}, invoice: { note: value } }, rules)).toEqual([]);
    });
  });
});
