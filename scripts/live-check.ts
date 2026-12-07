// Opt-in live check against the TEST environment (FR-033). Maintainer only, never in CI.
// Usage: cp creds.example.json creds.json (fill in; PEMs in .local/), then npm run live:check
//    or: STRALFORS_LIVE_CREDENTIALS=/path/to/credentials.json npm run live:check
//    or: npm run live:check -- --credentials /path/to/credentials.json
// The credentials file is JSON: { clientId, clientSecret, cert: { path }, key: { path },
// passphrase? }; PEM paths are relative to the credentials file. Inside this
// repository the file and the PEMs must be git-ignored (creds.json and .local/ are), so they can
// never be committed.
// The agreement id is not a credential: pass it per call like an application does, with
// `--action-id <uuid>` or STRALFORS_LIVE_ACTION_ID. It scopes the channel list and enables the
// validate dry run.
// Optional catalog probe (inputs from arguments or environment, never committed): `--catalog-code <4 digits>`
// (STRALFORS_LIVE_CATALOG_CODE) with `--catalog-organization <id>` or `--catalog-address <address>`
// (when both are passed, the organisation wins and the address is ignored)
// (STRALFORS_LIVE_CATALOG_ORGANIZATION / _ADDRESS); `--catalog-probe-codes <a,b,...>`
// (STRALFORS_LIVE_CATALOG_PROBE_CODES) tries each code with the identifier and reports accepted (200)
// or refused (400). It prints status, route count, directory names and error kinds, never values.
// Calls read and dry-run operations only; `send` is never called. Prints response shapes, counts
// and error kinds, never values or identifiers.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { Credentials } from '../src/index.ts';


const ENV = 'STRALFORS_LIVE_CREDENTIALS';
const LOCAL = 'creds.json';
function stop(msg: string): never {
  console.error(`live:check: ${msg}`);
  process.exit(2);
}
const inRepo = (p: string): boolean => {
  const rel = relative(process.cwd(), p);
  return !rel.startsWith('..') && !isAbsolute(rel);
};
const ignored = (p: string): boolean => {
  try {
    execFileSync('git', ['check-ignore', '-q', p], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
// A path inside the repository is allowed only when git ignores it.
const safe = (p: string): boolean => !inRepo(p) || ignored(p);

const flag = process.argv.indexOf('--credentials');
const given = flag >= 0 ? process.argv[flag + 1] : process.env[ENV];
const file = resolve(given === undefined || given === '' ? LOCAL : given);
if (!existsSync(file)) stop(`opt-in: copy creds.example.json to ${LOCAL} (git-ignored), or set ${ENV} / pass --credentials`);
if (!safe(file)) stop('a credentials file inside the repository must be git-ignored');
let credentials: Credentials;
try {
  credentials = JSON.parse(readFileSync(file, 'utf8')) as Credentials;
} catch {
  stop('the credentials file is not valid JSON');
}
const idFlag = process.argv.indexOf('--action-id');
const actionIdArg = idFlag >= 0 ? process.argv[idFlag + 1] : process.env['STRALFORS_LIVE_ACTION_ID'];
const actionId = actionIdArg === undefined || actionIdArg === '' ? undefined : actionIdArg;
const arg = (name: string, env: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : process.env[env];
  return v === undefined || v === '' ? undefined : v;
};
const catalogCode = arg('catalog-code', 'STRALFORS_LIVE_CATALOG_CODE');
const catalogOrganization = arg('catalog-organization', 'STRALFORS_LIVE_CATALOG_ORGANIZATION');
const catalogAddress = arg('catalog-address', 'STRALFORS_LIVE_CATALOG_ADDRESS');
const probeCodes = arg('catalog-probe-codes', 'STRALFORS_LIVE_CATALOG_PROBE_CODES')?.split(',').map((c) => c.trim()).filter((c) => c !== '') ?? [];
for (const pem of [credentials.cert, credentials.key])
  if (typeof pem === 'object' && pem !== null && 'path' in pem) {
    pem.path = resolve(dirname(file), pem.path);
    if (!safe(pem.path)) stop('certificate and key files inside the repository must be git-ignored');
  }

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
const parseOrUndefined = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
};
const keysOf = (o: unknown): string[] => (typeof o === 'object' && o !== null ? Object.keys(Array.isArray(o) ? (o[0] ?? {}) : o) : []);

// Key names of a schema-failed body, two levels deep, never values: enough to see which shape the
// server sent. A double-encoded JSON string is unwrapped first, as the transport does.
const keyNames = (raw: string | undefined): string => {
  let v = raw === undefined ? undefined : parseOrUndefined(raw);
  if (typeof v === 'string') v = parseOrUndefined(v);
  const node: unknown = Array.isArray(v) ? v[0] : v;
  const desc = keysOf(v).map((k) => {
    const sub = keysOf((node as Record<string, unknown>)[k]);
    return sub.length === 0 ? k : `${k}{${sub.join(',')}}`;
  });
  const list = desc.join(', ');
  return ` keys=${Array.isArray(v) ? `[${list}]` : list}`;
};

const check = async (name: string, f: () => Promise<string>): Promise<void> => {
  try {
    console.log(`ok    ${name}: ${await f()}`);
  } catch (e) {
    if (!isStralforsError(e)) return console.log(`fail  ${name}: non-SDK error`);
    // Field names and response paths only, never values.
    const counts = 'violations' in e ? ` violations=${e.violations.length}` : 'fields' in e ? ` fields=[${e.fields.join(', ')}]` : 'paths' in e ? ` paths=[${e.paths.join(', ')}]` : '';
    const keys = e.kind === 'schema' ? keyNames(e.rawBody) : '';
    console.log(`error ${name}: kind=${e.kind} status=${e.status ?? '-'} retryable=${e.retryable}${counts}${keys}`);
  }
};

try {
  await check('scopes', async () => `count=${(await client.scopes()).length}`);
  await check('omni.apiInfo', async () => shape(await client.omni.apiInfo()));
  // With an agreement id the channel lists are the agreement's, as in an application.
  const query = actionId === undefined ? {} : { actionId };
  // Rules and examples need a channel the server knows; never guess one.
  let channel: string | undefined;
  await check('omni.invoices.channels', async () => {
    const r = await client.omni.invoices.channels(query);
    channel = r.channels[0];
    return `scope=${r.scope} known=${r.channels.length} unknown=${r.unknown.length}`;
  });
  let letterChannel: string | undefined;
  await check('omni.letters.channels', async () => {
    const r = await client.omni.letters.channels(query);
    letterChannel = r.channels[0];
    return `scope=${r.scope} known=${r.channels.length} unknown=${r.unknown.length}`;
  });
  await check('omni.invoices.templates', async () => shape(await client.omni.invoices.templates()));
  await check('omni.letters.layouts', async () => shape(await client.omni.letters.templates()));
  const ic = channel, lc = letterChannel;
  if (ic === undefined) console.log('skip  omni.invoices.rules/example: no invoice channel listed');
  else {
    await check('omni.invoices.rules', async () => `rules=${(await client.omni.invoices.rules({ channel: ic })).rules?.length ?? 0}`);
    await check('omni.invoices.example', async () => shape(await client.omni.invoices.example({ channels: ic })));
  }
  if (lc === undefined) console.log('skip  omni.letters.rules/example: no letter channel listed');
  else {
    await check('omni.letters.rules', async () => `rules=${(await client.omni.letters.rules({ channel: lc })).rules?.length ?? 0}`);
    await check('omni.letters.example', async () => shape(await client.omni.letters.example({ channels: lc })));
  }
  if (actionId === undefined) console.log('skip  omni.invoices.validate: pass --action-id or set STRALFORS_LIVE_ACTION_ID');
  else
    await check('omni.invoices.validate (dry run, empty invoice)', async () =>
      shape(await client.omni.invoices.validate({ actionId, consignmentId: `live-check-${randomUUID()}`.slice(0, 50), document: { documentHeader: {}, invoice: {} } })));
  await check('lookup.read (random id)', async () => `state=${(await client.lookup.read(randomUUID())).state}`);
  await check('tracking.search (random invoice number)', async () => `documents=${(await client.tracking.search({ invoiceNumber: `live-check-${randomUUID()}` })).documents.length}`);
  // Catalog probe, opt-in: needs an identifier plus a code, or probe codes.
  const search = (code: string) =>
    catalogOrganization !== undefined ? client.catalog.routeForOrganization({ code, organizationNumber: catalogOrganization }) : client.catalog.routeForAddress({ code, address: catalogAddress ?? '' });
  if (catalogOrganization === undefined && catalogAddress === undefined) console.log('skip  catalog: pass --catalog-organization or --catalog-address (organisation wins if both) with --catalog-code');
  else {
    if (catalogCode === undefined) console.log('skip  catalog.route: pass --catalog-code');
    else
      await check('catalog.route', async () => {
        const r = await search(catalogCode);
        return `status=200 routes=${r.routes.length} preferred=${r.preferredRoute !== undefined} directories=[${[...new Set(r.routes.map((x) => String(x.directory)))].join(', ')}] error=${r.error === null || r.error === undefined ? 'none' : typeof r.error}`;
      });
    for (const code of probeCodes)
      try {
        await search(code);
        console.log(`ok    catalog.probe ${code}: accepted (200)`);
      } catch (e) {
        console.log(isStralforsError(e) ? `${e.kind === 'bad_request' ? 'ok   ' : 'error'} catalog.probe ${code}: ${e.kind === 'bad_request' ? 'refused (400)' : `kind=${e.kind} status=${e.status ?? '-'}`}` : `fail  catalog.probe ${code}: non-SDK error`);
      }
  }
} finally {
  await client.close();
}
