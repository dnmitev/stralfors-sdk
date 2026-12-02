// Opt-in live check against the TEST environment (FR-033). Maintainer only, never in CI.
// Usage: STRALFORS_LIVE_CREDENTIALS=/abs/path/outside/repo/credentials.json npm run live:check
//    or: npm run live:check -- --credentials /abs/path/outside/repo/credentials.json
// The credentials file is JSON: { clientId, clientSecret, cert: { path }, key: { path },
// passphrase?, actionId? }; it and the PEM files must live outside this repository. `actionId`
// (an agreement on TEST) enables the validate dry run.
// Calls read and dry-run operations only; `send` is never called. Prints response shapes, counts
// and error kinds, never values or identifiers.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import type { Credentials } from '../src/index.ts';


const ENV = 'STRALFORS_LIVE_CREDENTIALS';
function stop(msg: string): never {
  console.error(`live:check: ${msg}`);
  process.exit(2);
}
const outside = (p: string): boolean => {
  const rel = relative(process.cwd(), resolve(p));
  return rel.startsWith('..') || isAbsolute(rel);
};

const flag = process.argv.indexOf('--credentials');
const file = flag >= 0 ? process.argv[flag + 1] : process.env[ENV];
if (file === undefined || file === '') stop(`opt-in: set ${ENV} (or pass --credentials) to a credentials file outside the repository`);
if (!isAbsolute(file) || !outside(file)) stop('the credentials file must be an absolute path outside the repository');
if (!existsSync(file)) stop('the credentials file does not exist');
let parsed: Credentials & { actionId?: string };
try {
  parsed = JSON.parse(readFileSync(file, 'utf8')) as Credentials & { actionId?: string };
} catch {
  stop('the credentials file is not valid JSON');
}
const { actionId, ...credentials } = parsed;
for (const pem of [credentials.cert, credentials.key])
  if (typeof pem === 'object' && pem !== null && 'path' in pem && !outside(pem.path)) stop('certificate and key files must live outside the repository');

// Structure only: object keys, array lengths and primitive types, never values.
const shape = (v: unknown, depth = 0): string => {
  if (v === null) return 'null';
  if (Array.isArray(v)) return `[${v.length}${v.length > 0 ? ` x ${shape(v[0], depth + 1)}` : ''}]`;
  if (typeof v !== 'object') return typeof v;
  if (depth >= 3) return '{...}';
  return `{ ${Object.entries(v).map(([k, x]) => `${k}: ${shape(x, depth + 1)}`).join(', ')} }`;
};

// The built package (`npm run live:check` builds first); typed from src so typecheck needs no build.
const { createClient, isStralforsError }: typeof import('../src/index.ts') = await import(new URL('../dist/index.mjs', import.meta.url).href);
let client: ReturnType<typeof createClient>;
try {
  client = createClient({ environment: 'test', credentials });
} catch (e) {
  stop(`client not created: ${isStralforsError(e) && e.kind === 'config' ? `config field ${String((e as { field?: unknown }).field)}` : 'unexpected error'}`);
}
const check = async (name: string, f: () => Promise<string>): Promise<void> => {
  try {
    console.log(`ok    ${name}: ${await f()}`);
  } catch (e) {
    if (!isStralforsError(e)) return console.log(`fail  ${name}: non-SDK error`);
    const counts = 'violations' in e ? ` violations=${e.violations.length}` : 'fields' in e ? ` fields=${e.fields.length}` : '';
    console.log(`error ${name}: kind=${e.kind} status=${e.status ?? '-'} retryable=${e.retryable}${counts}`);
  }
};

try {
  await check('scopes', async () => `count=${(await client.scopes()).length}`);
  await check('omni.apiInfo', async () => shape(await client.omni.apiInfo()));
  let channel = 'Print';
  await check('omni.invoices.channels', async () => {
    const r = await client.omni.invoices.channels();
    channel = r.channels[0] ?? channel;
    return `scope=${r.scope} known=${r.channels.length} unknown=${r.unknown.length}`;
  });
  await check('omni.invoices.templates', async () => shape(await client.omni.invoices.templates()));
  await check('omni.letters.layouts', async () => shape(await client.omni.letters.templates()));
  await check('omni.invoices.rules', async () => `rules=${(await client.omni.invoices.rules({ channel })).rules?.length ?? 0}`);
  await check('omni.invoices.example', async () => shape(await client.omni.invoices.example({ channels: channel })));
  await check('omni.letters.example', async () => shape(await client.omni.letters.example({ channels: channel })));
  if (actionId === undefined) console.log('skip  omni.invoices.validate: no actionId in the credentials file');
  else
    await check('omni.invoices.validate (dry run, empty invoice)', async () =>
      shape(await client.omni.invoices.validate({ actionId, consignmentId: `live-check-${randomUUID()}`.slice(0, 50), document: { documentHeader: {}, invoice: {} } })));
  await check('lookup.read (random id)', async () => `state=${(await client.lookup.read(randomUUID())).state}`);
  await check('tracking.search (random invoice number)', async () => `documents=${(await client.tracking.search({ invoiceNumber: `live-check-${randomUUID()}` })).documents.length}`);
} finally {
  await client.close();
}
