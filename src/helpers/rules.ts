// Rule-tree parser and readable hints (FR-012, research R10). Pure, no I/O.
// Ported from the Apache-2.0 sibling MCP server (src/stralfors/rules.ts).
import type { Criterion, Rule, RulesResponse } from '../types/rules.js';

/** `Document.Invoice.PaymentMeans[].PaymentId` -> `document.invoice.paymentMeans[].paymentId`; `STT` -> `sTT`. */
export const toJsonPath = (parameter: string): string =>
  parameter
    .split('.')
    .map((s) => s.charAt(0).toLowerCase() + s.slice(1))
    .join('.');

type Kind = Criterion['kind'];
const SIMPLE: Readonly<Record<string, Kind>> = {
  Required: 'required',
  Optional: 'optional',
  ArrayExpected: 'array',
  ArrayWithValidItemsExpected: 'array_items',
  ValidDefaultChannel: 'valid_default_channel',
  ExactCasingExpected: 'exact_casing',
  NumericExpected: 'numeric',
  DecimalExpected: 'decimal',
  UniqueValueExpected: 'unique',
  DateNotInPastExpected: 'date_not_past',
  StartDateNotPastEndDateExpected: 'start_not_after_end_date',
  StartTimeNotPastEndTimeExpected: 'start_not_after_end_time',
  FileNameExpected: 'file_name',
};
const LISTS: Readonly<Record<string, Kind>> = { ValidItems: 'valid_items', ValidTemplates: 'valid_templates', ValidChannels: 'valid_channels' };
const WHEN: Readonly<Record<string, Kind>> = { RequiredWhen: 'required_when', OptionalWhen: 'optional_when', InvalidWhen: 'invalid_when' };
// own keys only: criterion text such as "constructor" must not hit Object.prototype
const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);
const NUMBER = /^-?\d+(\.\d+)?$/;
const DEPENDENCIES = /^HasDependencies\s*\((AnyRequired|AllRequired)\)\s*:?(.*)$/s;

/** Classifies one criterion string; anything unrecognised is `unknown` (D-RULES-FREE-TEXT, D-RULES-UNKNOWN-KINDS). */
export function parseCriterion(raw: string): Criterion {
  const text = raw.trim();
  const dep = DEPENDENCIES.exec(text);
  if (dep) return { raw, kind: 'has_dependencies', operator: dep[1] as 'AnyRequired' | 'AllRequired', ids: [...dep[2]!.matchAll(/#([^\s,:#]+)/g)].map((m) => m[1]!) };
  const i = text.indexOf(':');
  const head = (i < 0 ? text : text.slice(0, i)).trim();
  const rest = i < 0 ? '' : text.slice(i + 1).trim();
  const simple = own(SIMPLE, head);
  if (simple) return { raw, kind: simple } as Criterion;
  const list = own(LISTS, head);
  if (list) return { raw, kind: list as 'valid_items', values: rest.split(',').map((v) => v.trim()).filter(Boolean) };
  const when = own(WHEN, head);
  if (when) return { raw, kind: when as 'required_when', condition: rest };
  switch (head) {
    case 'ExpectedPattern':
      return { raw, kind: 'pattern', pattern: rest };
    case 'MinValue':
    case 'MaxValue':
      return NUMBER.test(rest) ? { raw, kind: head === 'MinValue' ? 'min_value' : 'max_value', value: rest } : { raw, kind: 'unknown' };
    case 'MaxCount': {
      const n = /\sis\s(\d+)\.?$/.exec(rest);
      return n ? { raw, kind: 'max_count', value: n[1]! } : { raw, kind: 'unknown' };
    }
    case 'CanNotBeCombinedWith':
      return rest ? { raw, kind: 'exclusive', field: rest } : { raw, kind: 'unknown' };
    case 'ValidationCriteria':
      return rest ? { raw, kind: 'validation_criteria', text: rest } : { raw, kind: 'unknown' };
    default:
      return { raw, kind: 'unknown' };
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const isList = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !isList(v);

/** Flat list of every rule in the tree, children after their parent (FR-012). Reads the nodes defensively; never throws. */
export function parseRules(res: RulesResponse): Rule[] {
  const out: Rule[] = [];
  const walk = (nodes: unknown, depth: number): void => {
    if (!isList(nodes)) return;
    for (const node of nodes) {
      if (!isObj(node)) continue;
      const parameter = str(node['parameter']) ?? '';
      const raw = node['ruleCriterias'];
      const criteria = (isList(raw) ? raw : []).filter((c) => typeof c === 'string').map(parseCriterion);
      const expectedPattern = str(node['expectedPattern']);
      // D-RULES-EXPECTED-PATTERN: a rule-level pattern counts as a criterion when the list names none
      if (expectedPattern && !criteria.some((c) => c.kind === 'pattern')) criteria.push({ raw: `ExpectedPattern: ${expectedPattern}`, kind: 'pattern', pattern: expectedPattern });
      const deps = node['dependencies'];
      const children = depth === 0 && isList(deps) ? deps.filter(isObj) : [];
      const op = node['dependencyOperator'];
      out.push({
        id: String(node['id'] ?? ''),
        tag: str(node['tag']),
        parameter,
        jsonPath: toJsonPath(parameter),
        criteria,
        expectedPattern,
        exampleValue: str(node['exampleValue']),
        dependencyOperator: op === 'AnyRequired' || op === 'AllRequired' ? op : null,
        dependsOn: children.map((c) => String(c['id'] ?? '')),
      });
      walk(children, depth + 1);
    }
  };
  walk((res as { rules?: unknown } | null | undefined)?.rules, 0);
  return out;
}

const LIST_CAP = 20;
const list = (values: readonly string[]): string => values.slice(0, LIST_CAP).join(', ') + (values.length > LIST_CAP ? `, ... (${values.length - LIST_CAP} more)` : '');
// D-RULES-DECIMAL-BOUNDS: the server's full decimal range means "no bound"
const DECIMAL_MIN = /^-79228162514264337593543950335(\.0+)?$/;
const DECIMAL_MAX = /^79228162514264337593543950335(\.0+)?$/;

/** The fixed sentence for one criterion, or undefined when it has none. */
export function hintFor(c: Criterion, path: string, id: string): string | undefined {
  switch (c.kind) {
    case 'required': return `${path} is required.`;
    case 'optional': return `${path} is optional.`;
    case 'required_when': return `${path} is required when ${c.condition}.`;
    case 'optional_when': return `${path} is optional when ${c.condition}.`;
    case 'invalid_when': return `${path} is invalid when ${c.condition}.`;
    // D-RULES-ARRAY-MARK: fields inside a list carry the list mark too
    case 'array': return `${path} is marked as a list; fields inside a list carry the same mark.`;
    case 'array_items': return `${path} is a list whose items follow their own rules.`;
    case 'valid_items': return `${path} must be one of: ${list(c.values)}.`;
    case 'valid_templates': return `${path} must be one of the standard templates ${list(c.values)}.`;
    case 'valid_channels': return `${path} may only contain channels the agreement allows: ${list(c.values)}.`;
    case 'valid_default_channel': return `The first entry of ${path} must be the agreement's default channel.`;
    case 'exact_casing': return `${path} is case-sensitive; use the exact spelling of the allowed values.`;
    case 'numeric': return `${path} must contain digits only.`;
    case 'decimal': return `${path} must be a decimal number.`;
    case 'min_value': return DECIMAL_MIN.test(c.value) ? undefined : `${path} must be at least ${c.value}.`;
    case 'max_value': return DECIMAL_MAX.test(c.value) ? undefined : `${path} must be at most ${c.value}.`;
    case 'max_count': return `${path} may contain at most ${c.value} items.`;
    case 'unique': return `Values of ${path} must be unique.`;
    case 'date_not_past': return `${path} must not be a date in the past.`;
    case 'start_not_after_end_date': return `The start date of ${path} must not be after its end date.`;
    case 'start_not_after_end_time': return `The start time of ${path} must not be after its end time.`;
    case 'file_name': return `${path} must be a file name with an extension.`;
    case 'exclusive': return `${path} cannot be set together with ${c.field}.`;
    case 'has_dependencies': return `When ${path} is present, ${c.operator === 'AnyRequired' ? 'any one of' : 'all of'} these rules apply: ${c.ids.join(', ')}.`;
    case 'validation_criteria': return `Rule note: ${c.text}`;
    case 'pattern': return `${path} must match the pattern ${c.pattern}.`;
    case 'unknown': return `${path} has a rule of a kind this SDK does not know (rule ${id}).`;
  }
}

/** Readable hints for one rule, duplicates removed (FR-012). */
export const hintsFor = (rule: Rule): string[] => [...new Set(rule.criteria.map((c) => hintFor(c, rule.jsonPath, rule.id)).filter((h) => h !== undefined))];
