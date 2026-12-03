// Offline check of a document against parsed rules (FR-013, FR-014, research R10). Emits only
// findings it is certain of; anything uncertain is left to the server dry run. Never throws.
// Ported from the Apache-2.0 sibling MCP server (src/stralfors/local-check.ts).
import { createContext, Script } from 'node:vm';
import type { Criterion, Finding, Rule } from '../types/rules.js';
import { hintFor } from './rules.js';

const MAX_FINDINGS = 200;
const MAX_PATTERN = 500;
// ponytail: a longer value is left to the dry run; with the risky-shape screen this bounds regex work
const MAX_TEXT = 500;
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const PLAIN = /^-?\d+(\.\d+)?$/;
const ABSENT = Symbol('absent');
const DAY_MS = 86_400_000;
type Obj = Record<string, unknown>;

const isList = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !isList(v);
const get = (o: Obj, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : ABSENT); // own properties only
/** Own key, exact spelling first, else any casing: presence only, never for value checks (D-RULES-KEY-CASING). */
const find = (o: Obj, k: string): unknown => {
  if (Object.hasOwn(o, k)) return o[k];
  const lower = k.toLowerCase();
  const hit = Object.keys(o).find((x) => x.toLowerCase() === lower);
  return hit === undefined ? ABSENT : o[hit];
};
/** An empty string counts as absent, except for Required. */
const present = (v: unknown): boolean => v !== ABSENT && v !== null && v !== '';
const camel = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const parseDec = (s: string) => {
  const [i = '', f = ''] = s.replace('-', '').split('.');
  const int = i.replace(/^0+/, '');
  const frac = f.replace(/0+$/, '');
  return { neg: s.startsWith('-') && (int !== '' || frac !== ''), int, frac };
};
/** Exact decimal comparison of two PLAIN numbers, no float rounding. */
function decCmp(a: string, b: string): number {
  const x = parseDec(a);
  const y = parseDec(b);
  if (x.neg !== y.neg) return x.neg ? -1 : 1;
  const mag = x.int.length !== y.int.length ? x.int.length - y.int.length : cmp(x.int, y.int) || cmp(x.frac, y.frac);
  return Math.sign(mag) * (x.neg ? -1 : 1);
}

const plain = (v: unknown): string | undefined => {
  const s = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;
  return s !== undefined && PLAIN.test(s) ? s : undefined;
};

const MAX_DEPTH = 5;
const QUANT = /^\{\d*,\d*\}/;
/**
 * True for shapes that backtrack exponentially: a quantified group whose body holds a quantifier or
 * an alternation, e.g. (a+)+ (.*)* (a|aa)+, and groups nested deeper than MAX_DEPTH.
 * ponytail: textual scan; it may skip a safe pattern (left to the dry run), polynomial shapes
 * such as a*a*b are caught by the time budget instead.
 */
function risky(p: string): boolean {
  const stack: boolean[] = [];
  let inClass = false;
  for (let i = 0; i < p.length; i++) {
    const ch = p[i]!;
    if (ch === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === '(') {
      if (stack.length >= MAX_DEPTH) return true;
      stack.push(false);
    } else if (ch === ')') {
      const inner = stack.pop();
      if (inner === undefined) continue; // unbalanced: RegExp rejects it
      const next = p[i + 1];
      if (inner && (next === '+' || next === '*' || (next === '{' && QUANT.test(p.slice(i + 1))))) return true;
      if (inner && stack.length > 0) stack[stack.length - 1] = true;
    } else if (stack.length > 0 && (ch === '+' || ch === '*' || ch === '|' || (ch === '{' && QUANT.test(p.slice(i))))) stack[stack.length - 1] = true;
  }
  return false;
}

/**
 * D-RULES-DOTNET-PATTERNS: .NET syntax JavaScript accepts but reads differently: \A \Z \z \G are
 * literal letters, \p{..} is literal without the u flag, [a-z-[aeiou]] is class subtraction. Other
 * .NET-only constructs (inline options, atomic groups, ...) make `new RegExp` throw.
 */
const dotnetOnly = (p: string): boolean => /(?<!\\)(?:\\\\)*(?:\\(?:[AZzG]|[pP]\{)|-\[)/.test(p);
/** Shorthand classes and word boundaries match Unicode in .NET, ASCII only in JavaScript. */
const unicodeSensitive = (p: string): boolean => /(?<!\\)(?:\\\\)*\\[wWdDbBsS]/.test(p);
// .NET `$` also matches before a final line feed and `.` differs on \r and Unicode line breaks:
// any value outside printable ASCII is uncertain whenever the pattern has a shorthand class, `$` or `.`.
const NON_PRINTABLE_ASCII = /[^ -~]/;

// Every match runs under a hard time budget; the engine is interrupted when it overruns.
const sandbox = createContext({ re: null, s: '' });
const probe = new Script('re.test(s)');
const REGEX_BUDGET_MS = 20;
const MAX_TIMED_MATCHES = 500; // per call: each timed match costs a watchdog thread
let timedLeft = MAX_TIMED_MATCHES;
/** One timed match; undefined when it overran the budget. */
function matches(re: RegExp, v: string): boolean | undefined {
  sandbox['re'] = re;
  sandbox['s'] = v;
  try {
    return probe.runInContext(sandbox, { timeout: REGEX_BUDGET_MS }) === true;
  } catch {
    return undefined;
  }
}

const compiled = new Map<string, RegExp | undefined>();
/** Compiles a vendor pattern once; undefined when it is too long, risky, .NET-only or unparseable. */
function compile(pattern: string): RegExp | undefined {
  if (pattern.length > MAX_PATTERN) return undefined;
  if (compiled.has(pattern)) return compiled.get(pattern);
  let re: RegExp | undefined;
  if (!risky(pattern) && !dotnetOnly(pattern))
    try {
      re = new RegExp(pattern);
    } catch {
      // unparseable in JavaScript: the dry run decides
    }
  // ponytail: patterns come from a few channels' rules; the cap only bounds memory
  if (compiled.size >= 1000) compiled.clear();
  compiled.set(pattern, re);
  return re;
}

function patternViolated(pattern: string, v: string): boolean {
  if (v.length > MAX_TEXT) return false;
  const re = compile(pattern);
  if (re === undefined) return false;
  if (NON_PRINTABLE_ASCII.test(v) && (unicodeSensitive(pattern) || /[.$]/.test(pattern))) return false;
  if (timedLeft <= 0) return false;
  timedLeft--;
  const ok = matches(re, v);
  if (ok === undefined) {
    compiled.set(pattern, undefined); // overran: never tried again
    return false;
  }
  return !ok;
}

/**
 * True when the value certainly violates the criterion. `v` is read under the exact key, `loose`
 * under any casing. `day` is undefined when `today` is invalid.
 */
function violates(c: Criterion, v: unknown, loose: unknown, parent: Obj, day: string | undefined): boolean {
  if (c.kind === 'required') return loose === ABSENT || loose === null || loose === '' || (isList(loose) && loose.length === 0);
  if (c.kind === 'exclusive') return present(loose) && present(find(parent, camel(c.field)));
  if (!present(v)) return false;
  const scalar = typeof v === 'string' || typeof v === 'number';
  switch (c.kind) {
    // D-RULES-ARRAY-MARK: `array` is never certain, strings inside a list carry the mark too
    // ponytail: case-insensitive comparison, never a false rejection; exact casing is left to the dry run
    case 'valid_items':
    case 'valid_templates':
      return scalar && !c.values.some((x) => x.toLowerCase() === String(v).toLowerCase());
    case 'pattern':
      return typeof v === 'string' && patternViolated(c.pattern, v);
    case 'numeric':
      return typeof v === 'string' ? !/^\d+$/.test(v) : typeof v === 'number' && Number.isFinite(v) && !(Number.isInteger(v) && v >= 0);
    case 'decimal':
      return typeof v === 'string' && !DECIMAL.test(v);
    case 'min_value':
    case 'max_value': {
      const a = plain(v);
      const b = plain(c.value);
      return a !== undefined && b !== undefined && (c.kind === 'min_value' ? decCmp(a, b) < 0 : decCmp(a, b) > 0);
    }
    case 'max_count':
      return isList(v) && v.length > Number(c.value);
    case 'unique':
      return isList(v) && v.every((x) => x === null || typeof x !== 'object') && new Set(v.map((x) => `${typeof x}:${String(x)}`)).size < v.length;
    case 'date_not_past': {
      if (day === undefined || typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(v)) return false;
      const t = Date.parse(v);
      return !Number.isNaN(t) && (v.length === 10 ? v : new Date(t).toISOString().slice(0, 10)) < day;
    }
    default:
      return false;
  }
}

/** Values under a path, keys matched in any casing; a list segment yields one value per item. */
function resolve(node: unknown, segs: readonly string[]): unknown[] {
  if (segs.length === 0) return [node];
  if (!isObj(node)) return [];
  const [seg = '', ...rest] = segs;
  const isArr = seg.endsWith('[]');
  const next = find(node, isArr ? seg.slice(0, -2) : seg);
  if (!isArr) return rest.length === 0 ? [next] : resolve(next, rest);
  return isList(next) ? next.flatMap((item) => resolve(item, rest)) : [];
}

/**
 * Checks a document against parsed rules (FR-013). Returns only certain findings: unknown kinds,
 * unsafe patterns and matches over the time budget never produce one (FR-014). Never throws.
 *
 * `document` is the document object (`request.document`), not the send request. `Finding.path` is
 * the rule's JSON path with concrete indices (`document.invoice.paymentMeans[1].paymentId`); the
 * server's `Violation.path` has no `document.` prefix. Children of a dependency apply only when
 * the parent value is present; children of an AnyRequired parent are exempt from their own
 * Required. An empty string counts as absent for every kind except Required. Key presence
 * (Required, exclusivity, the walk) ignores casing on own keys; value checks use the exact key.
 * Check against rules fetched for the same environment, agreement, channel and template as the
 * send; the rules of one contract do not hold for another.
 */
export function localCheck(document: unknown, rules: readonly Rule[], today: Date = new Date()): Finding[] {
  if (!isObj(document) || !isList(rules)) return [];
  timedLeft = MAX_TIMED_MATCHES;
  // a day of margin covers the server's time zone; an invalid date disables the date check
  const t = today instanceof Date ? today.getTime() - DAY_MS : Number.NaN;
  const day = Number.isNaN(t) ? undefined : new Date(t).toISOString().slice(0, 10);
  // any one child of an AnyRequired parent suffices, so `required` on such a child is not certain
  const anyGroup = new Set<string>();
  const parentOf = new Map<string, Rule>();
  for (const r of rules) {
    for (const id of r.dependsOn) parentOf.set(id, r);
    const anyText = r.criteria.flatMap((c) => (c.kind === 'has_dependencies' && c.operator === 'AnyRequired' ? c.ids : []));
    if (r.dependencyOperator === 'AnyRequired' || anyText.length > 0) for (const id of [...r.dependsOn, ...anyText]) anyGroup.add(id);
  }
  const optional = new Set(rules.filter((r) => r.criteria.some((c) => c.kind === 'optional_when')).map((r) => r.jsonPath));
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const rule of rules) {
    const segs = rule.jsonPath.split('.').slice(1); // the first segment names the document itself
    if (segs.length === 0) continue;
    // a dependency child applies only when every instance of its parent value is present
    const parent = parentOf.get(rule.id);
    if (parent !== undefined) {
      const values = resolve(document, parent.jsonPath.split('.').slice(1));
      if (values.length === 0 || !values.every(present)) continue;
    }
    const apply = (node: Obj, key: string, path: string): void => {
      const v = get(node, key);
      const loose = find(node, key);
      for (const c of rule.criteria) {
        if (out.length >= MAX_FINDINGS) return;
        if (c.kind === 'required' && (anyGroup.has(rule.id) || optional.has(rule.jsonPath))) continue;
        if (!violates(c, v, loose, node, day)) continue;
        const message = hintFor(c, path, rule.id);
        const dup = `${rule.id}\0${path}\0${c.kind}`;
        if (message === undefined || seen.has(dup)) continue;
        seen.add(dup);
        out.push({ ruleId: rule.id, ...(rule.tag ? { tag: rule.tag } : {}), path, criteria: [c.raw], message });
      }
    };
    const walk = (node: Obj, i: number, prefix: string): void => {
      const seg = segs[i] ?? '';
      const isArr = seg.endsWith('[]');
      const key = isArr ? seg.slice(0, -2) : seg;
      if (i === segs.length - 1) return apply(node, key, `${prefix}.${key}`);
      const next = find(node, key);
      if (isArr) {
        if (!isList(next)) return;
        for (const [n, item] of next.entries()) if (out.length < MAX_FINDINGS && isObj(item)) walk(item, i + 1, `${prefix}.${key}[${n}]`);
      } else if (isObj(next)) walk(next, i + 1, `${prefix}.${key}`);
    };
    walk(document, 0, 'document');
  }
  return out.toSorted((a, b) => cmp(a.path, b.path) || cmp(a.ruleId ?? '', b.ruleId ?? ''));
}
