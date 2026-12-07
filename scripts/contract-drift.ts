// Contract drift check (FR-041 c, research R18).
// Usage: node scripts/contract-drift.ts
// Fetches the public vendor OpenAPI documents from the public developer portal into the
// gitignored specs-vendor/ directory, then compares the field paths of the request and response
// schemas the SDK uses with the field paths of the hand-written types in src/types (read with the
// TypeScript compiler API). Prints field paths and type kinds only, never descriptions, examples
// or any other spec content.
//   + <pair> <path> <kind>             in the vendor schema, not in the SDK type (fields under an
//                                      SDK object with an index signature are kept, so not listed)
//   - <pair> <path>                    in the SDK type, not in the vendor schema
//   ~ <pair> <path> vendor:<k> sdk:<k> both, different kinds
// Lines listed in scripts/contract-drift.baseline.txt are known, accepted differences.
// Exit 0: no new drift; 1: new drift or a baseline entry that no longer applies; 2: setup error.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const PORTAL = 'https://developer.stralfors.com/swagger/spec';
const DIR = 'specs-vendor';
const BASELINE = 'scripts/contract-drift.baseline.txt';

// [pair name, spec, vendor schema, SDK type expression, SDK-only fields to skip]
const PAIRS: [string, string, string, string, string[]][] = [
  ['omni.sendInvoice', 'apiomni__production_', 'CreateInvoiceV2Dto', 'SendRequest<InvoiceDocument>', []],
  ['omni.sendLetter', 'apiomni__production_', 'CreateLetterV2Dto', 'SendRequest<LetterDocument>', []],
  ['omni.apiInfo', 'apiomni__production_', 'ApiInfoResponse', 'ApiInfo', []],
  ['omni.template', 'apiomni__production_', 'TemplateDto', 'InvoiceTemplate', []],
  ['omni.rules', 'apiomni__production_', 'ChannelRuleDto', 'RulesResponse', []],
  ['lookup.start', 'channellookup__production_', 'NewLookupRequestBody', 'LookupRequest', []],
  ['lookup.started', 'channellookup__production_', 'NewLookupResponse', 'LookupStarted', []],
  ['lookup.read', 'channellookup__production_', 'PollLookupResponse', "Extract<LookupRead, { state: 'done' }>", ['state']],
  ['lookup.startExtended', 'channellookup__production_', 'NewExtendedLookupRequestBody', 'ExtendedLookupRequest', []],
  ['lookup.startedExtended', 'channellookup__production_', 'NewExtendedLookupResponse', 'LookupStarted', []],
  ['lookup.readExtended', 'channellookup__production_', 'PollExtendedLookupResponse', "Extract<ExtendedLookupRead, { state: 'done' }>", ['state']],
  ['tracking.search', 'track_and_trace__production_', 'DocumentsResponse', 'TrackPage', []],
  ['tracking.history', 'track_and_trace__production_', 'DocumentInfoWithHistoryResponse', 'DocumentHistory', []],
  ['catalog.route', 'edi_catalog_search', 'SelectedRoute', 'RouteSelection', []],
];

type Kind = 'string' | 'number' | 'boolean' | 'object' | 'array' | 'unknown';
type Paths = Map<string, Set<Kind>>;
const add = (paths: Paths, path: string, kind: Kind): void => {
  if (path !== '') paths.set(path, (paths.get(path) ?? new Set()).add(kind));
};
const join = (base: string, key: string): string => (base === '' ? key : `${base}.${key}`);

// Vendor side: walk an OpenAPI 3 schema ($ref, allOf/oneOf/anyOf, properties, items).
interface Schema {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
}
function vendorPaths(schemas: Record<string, Schema>, root: Schema): Paths {
  const paths: Paths = new Map();
  const walk = (s: Schema, path: string, seen: readonly string[]): void => {
    if (s.$ref !== undefined) {
      const name = s.$ref.split('/').pop() ?? '';
      const target = schemas[name];
      if (target !== undefined && !seen.includes(name)) walk(target, path, [...seen, name]);
      else add(paths, path, 'object');
      return;
    }
    for (const sub of [...(s.allOf ?? []), ...(s.oneOf ?? []), ...(s.anyOf ?? [])]) walk(sub, path, seen);
    const type = [s.type ?? []].flat().find((t) => t !== 'null');
    if (type === 'array' || s.items !== undefined) {
      add(paths, path, 'array');
      if (s.items !== undefined) walk(s.items, `${path}[]`, seen);
    } else if (type === 'object' || s.properties !== undefined) {
      add(paths, path, 'object');
      for (const [k, v] of Object.entries(s.properties ?? {})) walk(v, join(path, k), seen);
    } else if (type === 'integer' || type === 'number') add(paths, path, 'number');
    else if (type === 'string' || type === 'boolean') add(paths, path, type);
    else if (s.allOf === undefined && s.oneOf === undefined && s.anyOf === undefined) add(paths, path, 'unknown');
  };
  walk(root, '', []);
  return paths;
}

// SDK side: resolve each type expression in a virtual module next to src/ and walk its properties.
const parent = (p: string): string => (p.endsWith('[]') ? p.slice(0, -2) : p.slice(0, Math.max(0, p.lastIndexOf('.'))));

function sdkPaths(): Map<string, { paths: Paths; open: Set<string> }> {
  const file = resolve('src/__contract_drift__.ts');
  const text = [
    "import type { ApiInfo, DocumentHistory, ExtendedLookupRead, ExtendedLookupRequest, InvoiceDocument, InvoiceTemplate, LetterDocument, LookupRead, LookupRequest, LookupStarted, RouteSelection, RulesResponse, SendRequest, TrackPage } from './index.js';",
    ...PAIRS.map(([, , , expr], i) => `export type T${i} = ${expr};`),
  ].join('\n');
  const options: ts.CompilerOptions = { strict: true, noEmit: true, skipLibCheck: true, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2023, types: [] };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists } = host;
  host.getSourceFile = (name, lang, ...rest) => (resolve(name) === file ? ts.createSourceFile(name, text, lang, true) : getSourceFile.call(host, name, lang, ...rest));
  host.fileExists = (name) => resolve(name) === file || fileExists.call(host, name);
  const program = ts.createProgram([file], options, host);
  const errors = ts.getPreEmitDiagnostics(program, program.getSourceFile(file));
  if (errors.length > 0) throw new Error(`SDK types did not resolve: ${ts.flattenDiagnosticMessageText(errors[0]?.messageText ?? '', ' ')}`);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const module = source === undefined ? undefined : checker.getSymbolAtLocation(source);
  const out = new Map<string, { paths: Paths; open: Set<string> }>();
  for (const sym of module === undefined ? [] : checker.getExportsOfModule(module)) {
    const paths: Paths = new Map();
    const open = new Set<string>();
    const walk = (type: ts.Type, path: string, seen: readonly ts.Type[]): void => {
      const t = checker.getNonNullableType(type);
      if (t.isUnion()) return t.types.forEach((u) => walk(u, path, seen));
      if (t.flags & ts.TypeFlags.StringLike) return add(paths, path, 'string');
      if (t.flags & ts.TypeFlags.NumberLike) return add(paths, path, 'number');
      if (t.flags & ts.TypeFlags.BooleanLike) return add(paths, path, 'boolean');
      if (t.isIntersection() && t.types.some((u) => u.flags & ts.TypeFlags.StringLike)) return add(paths, path, 'string');
      if (checker.isArrayType(t) || checker.isTupleType(t)) {
        add(paths, path, 'array');
        const [item] = checker.getTypeArguments(t as ts.TypeReference);
        if (item !== undefined) walk(item, `${path}[]`, seen);
        return;
      }
      if (t.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) {
        add(paths, path, 'object');
        if (checker.getIndexInfosOfType(t).length > 0) open.add(path);
        if (seen.includes(t)) return;
        for (const p of checker.getPropertiesOfType(t)) {
          const decl = p.valueDeclaration ?? p.declarations?.[0];
          if (decl !== undefined) walk(checker.getTypeOfSymbolAtLocation(p, decl), join(path, p.name), [...seen, t]);
        }
        return;
      }
      add(paths, path, 'unknown');
    };
    walk(checker.getDeclaredTypeOfSymbol(sym), '', []);
    out.set(sym.name, { paths, open });
  }
  return out;
}

async function fetchSpecs(): Promise<void> {
  mkdirSync(DIR, { recursive: true });
  for (const name of new Set(PAIRS.map(([, spec]) => spec))) {
    const res = await fetch(`${PORTAL}/${name}.json`, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`fetching spec ${name} answered ${res.status}`);
    writeFileSync(`${DIR}/${name}.json`, await res.text());
  }
}

try {
  await fetchSpecs();
  const sdk = sdkPaths();
  const lines: string[] = [];
  let vendorCount = 0;
  let sdkCount = 0;
  PAIRS.forEach(([pair, spec, schema, , skip], i) => {
    const doc = JSON.parse(readFileSync(`${DIR}/${spec}.json`, 'utf8')) as { components?: { schemas?: Record<string, Schema> } };
    const schemas = doc.components?.schemas ?? {};
    const root = schemas[schema];
    if (root === undefined) return lines.push(`! ${pair} vendor schema missing`);
    const v = vendorPaths(schemas, root);
    const { paths: s, open } = sdk.get(`T${i}`) ?? { paths: new Map<string, Set<Kind>>(), open: new Set<string>() };
    const covered = (p: string): boolean => {
      for (let q = parent(p); ; q = parent(q)) {
        if (open.has(q)) return true;
        if (q === '') return false;
      }
    };
    for (const k of skip) for (const p of s.keys()) if (p === k || p.startsWith(`${k}.`) || p.startsWith(`${k}[]`)) s.delete(p);
    vendorCount += v.size;
    sdkCount += s.size;
    for (const [p, kinds] of v) {
      const mine = s.get(p);
      if (mine === undefined) {
        if (!covered(p)) lines.push(`+ ${pair} ${p} ${[...kinds].join('|')}`);
      } else if (![...kinds].some((k) => k === 'unknown' || mine.has(k) || mine.has('unknown')))
        lines.push(`~ ${pair} ${p} vendor:${[...kinds].join('|')} sdk:${[...mine].join('|')}`);
    }
    for (const p of s.keys()) if (!v.has(p)) lines.push(`- ${pair} ${p}`);
  });
  const baseline = new Set(existsSync(BASELINE) ? readFileSync(BASELINE, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#')) : []);
  const fresh = lines.filter((l) => !baseline.has(l));
  const stale = [...baseline].filter((l) => !lines.includes(l));
  console.log(`contract-drift: ${PAIRS.length} pairs, ${vendorCount} vendor paths, ${sdkCount} SDK paths, ${lines.length} differences (${lines.length - fresh.length} in baseline)`);
  if (fresh.length > 0) console.log(`\nNew differences:\n${fresh.join('\n')}`);
  if (stale.length > 0) console.log(`\nBaseline entries that no longer apply (remove them):\n${stale.join('\n')}`);
  if (fresh.length > 0 || stale.length > 0) process.exitCode = 1;
} catch (e) {
  console.error(`contract-drift: ${e instanceof Error ? e.message : 'failed'}`);
  process.exitCode = 2;
}
