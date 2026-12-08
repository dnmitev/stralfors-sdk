// EDI Catalog route selection by organisation number through the public client against the local
// mTLS server (Story 1 #1-#4, Story 3 #1, FR-044, FR-049, SC-013). All values are synthetic.
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const PATH = '/rest/edi/v1/catalog/routeselector/companies';
const ORG = 'org-0000000001';

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = () => {
  const c = createClient({
    environment: 'test',
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  open.push(c);
  return c;
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);
const sent = () => server.apiRequests()[0]!;
const params = () => new URL(sent().url, 'https://x').searchParams;
const NO_MATCH = { preferredRoute: null, routes: [], error: null };

beforeAll(async () => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe('request shape (Story 1 #1-#3)', () => {
  it('Story 1 #1, FR-044: GET on the companies path with code, organizationNumber and the default documentTypes=INVOICE', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG });
    expect(server.apiRequests()).toHaveLength(1);
    expect(sent().method).toBe('GET');
    expect(new URL(sent().url, 'https://x').pathname).toBe(PATH);
    expect(sent().url.startsWith(`${PATH}?`)).toBe(true);
    expect(params().get('code')).toBe('0007');
    expect(params().get('organizationNumber')).toBe(ORG);
    expect(params().getAll('documentTypes')).toEqual(['INVOICE']);
    expect([...params().keys()].toSorted()).toEqual(['code', 'documentTypes', 'organizationNumber']);
  });

  it('Story 1 #1, FR-044: an empty documentTypes array also sends the default', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, documentTypes: [] });
    expect(params().getAll('documentTypes')).toEqual(['INVOICE']);
  });

  it('Story 1 #2: directories are sent as repeated parameters', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, directories: ['PEPPOL', 'NEMHANDEL'] });
    expect(params().getAll('directories')).toEqual(['PEPPOL', 'NEMHANDEL']);
    expect(sent().url).toContain('directories=PEPPOL&directories=NEMHANDEL');
  });

  it('Story 1 #3, FR-044, FR-045: directoryOrder arrives comma-joined as one parameter while directories repeat', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, directories: ['PEPPOL', 'INFOLINK'], directoryOrder: ['PEPPOL', 'INFOLINK'] });
    expect(sent().url).toContain('directoryOrder=PEPPOL%2CINFOLINK');
    expect(sent().url.match(/directoryOrder=/g)).toHaveLength(1);
    expect(params().getAll('directoryOrder')).toEqual(['PEPPOL,INFOLINK']);
    expect(sent().url.match(/directories=/g)).toHaveLength(2);
  });

  it('FR-044: empty directories and directoryOrder omit their parameters', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, directories: [], directoryOrder: [] });
    expect(params().has('directories')).toBe(false);
    expect(params().has('directoryOrder')).toBe(false);
  });

  it('FR-044: sender and tenantId are passed through unchanged', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    const tenantId = randomUUID();
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, sender: 'example sender', tenantId });
    expect(params().get('sender')).toBe('example sender');
    expect(params().get('tenantId')).toBe(tenantId);
  });

  it('FR-044: headers are Accept application/json and a bearer token, with no cookie', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG });
    expect(sent().headers['accept']).toBe('application/json');
    expect(sent().headers['authorization']).toBe(`Bearer ${server.issued[0]}`);
    expect(sent().headers['cookie']).toBeUndefined();
  });
});

describe('answers (Story 1 #1, #2, #4, FR-048, FR-049)', () => {
  it('Story 1 #4, FR-049, D-CATALOG-NO-MATCH-200: the observed no-match body resolves to an empty selection and nothing throws', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    const selection = await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG });
    expect(selection.routes).toEqual([]);
    expect('preferredRoute' in selection).toBe(false);
  });

  it('Story 1 #1, #2, FR-048: a synthetic found route is returned typed with unknown fields kept', async () => {
    server = await startServer(pki);
    const route = { directory: 'PEPPOL', address: 'example.com:0000', format: 'example-format', code: '0007', infolink: { address: 'infolink-0001', messageType: 'example-type', extra: 'kept' }, routeNote: 'kept' };
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, { preferredRoute: route, routes: [route, { directory: 'FUTURE-DIRECTORY', address: 'example.com:0001' }], error: null, serverNote: 'kept' }));
    const selection = await client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG, directories: ['PEPPOL'] });
    expect(selection.preferredRoute).toEqual(route);
    expect(selection.routes).toEqual([route, { directory: 'FUTURE-DIRECTORY', address: 'example.com:0001' }]);
    expect(selection['serverNote']).toBe('kept');
    expect(selection.error).toBeNull();
  });

  it('FR-049: a non-null error field is kept as received and does not throw', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, { preferredRoute: null, routes: [], error: { note: 'example' } }));
    await expect(client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG })).resolves.toMatchObject({ routes: [], error: { note: 'example' } });
  });

  it('FR-028: an answer with a wrong-typed routes field -> schema', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, { routes: 'none' }));
    const e = narrow(await rejection(client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG })), 'schema');
    expect(e.operation).toBe('catalog.routeForOrganization');
  });
});

describe('local checks send nothing (SC-013, FR-047)', () => {
  it.each([
    ['a code that is not four digits', { code: '00070', organizationNumber: ORG }, ['code']],
    ['a blank organisation number', { code: '0007', organizationNumber: '  ' }, ['organizationNumber']],
    ['an unknown directory', { code: '0007', organizationNumber: ORG, directories: ['NOPE'] }, ['directories']],
    ['an unknown directory in the order', { code: '0007', organizationNumber: ORG, directoryOrder: ['NOPE'] }, ['directoryOrder']],
    ['an unknown document type', { code: '0007', organizationNumber: ORG, documentTypes: ['PAYSLIP'] }, ['documentTypes']],
    ['both identifiers', { code: '0007', organizationNumber: ORG, address: 'example.com:0000' }, ['address', 'organizationNumber']],
  ])('SC-013: %s -> request_invalid, zero requests (token included)', async (_label, query, fields) => {
    server = await startServer(pki);
    const e = narrow(await rejection(client().catalog.routeForOrganization(query as never)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(fields);
    expect(e.operation).toBe('catalog.routeForOrganization');
    expect(server.requests).toHaveLength(0);
  });
});

describe('statuses (FR-044, FR-049, Story 3 #1)', () => {
  it('FR-044: a 401 is replayed once with a fresh token', async () => {
    server = await startServer(pki);
    let n = 0;
    server.route(`GET ${PATH}`, (_q, res) => (n++ === 0 ? json(res, 401, {}) : json(res, 200, NO_MATCH)));
    await expect(client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG })).resolves.toMatchObject({ routes: [] });
    expect(server.apiRequests()).toHaveLength(2);
    expect(server.tokenRequests()).toHaveLength(2);
    expect(server.apiRequests()[1]!.headers['authorization']).toBe(`Bearer ${server.issued[1]}`);
  });

  it('Story 3 #1: a 403 is forbidden with the status kept', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 403, { message: 'Access Denied' }));
    const e = narrow(await rejection(client().catalog.routeForOrganization({ code: '0007', organizationNumber: ORG })), 'forbidden');
    expect(e.status).toBe(403);
    expect(e.operation).toBe('catalog.routeForOrganization');
    expect(server.apiRequests()).toHaveLength(1);
  });
});
