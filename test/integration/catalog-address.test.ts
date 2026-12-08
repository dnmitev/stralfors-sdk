// EDI Catalog route selection by address through the public client against the local mTLS server
// (Story 2 #1-#2, FR-044..FR-047, FR-049, SC-013). Same no-match shape as companies (research R4b). All values are synthetic.
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const PATH = '/rest/edi/v1/catalog/routeselector/addresses';
const ADDR = 'example.com:0000';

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

const OP = 'catalog.routeForAddress';

describe('request shape (Story 2 #1-#2)', () => {
  it('Story 2 #1, FR-044: GET on the addresses path with code, address and the default documentTypes=INVOICE', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForAddress({ code: '0007', address: ADDR });
    expect(server.apiRequests()).toHaveLength(1);
    expect(sent().method).toBe('GET');
    expect(new URL(sent().url, 'https://x').pathname).toBe(PATH);
    expect(params().get('code')).toBe('0007');
    expect(params().get('address')).toBe(ADDR);
    expect(params().getAll('documentTypes')).toEqual(['INVOICE']);
    expect([...params().keys()].toSorted()).toEqual(['address', 'code', 'documentTypes']);
  });

  it('Story 2 #1, FR-044, FR-045: directories repeat, directoryOrder is comma-joined, sender and tenantId pass through', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    const tenantId = randomUUID();
    await client().catalog.routeForAddress({ code: '0007', address: ADDR, directories: ['PEPPOL', 'INFOLINK'], directoryOrder: ['PEPPOL', 'INFOLINK'], sender: 'example sender', tenantId });
    expect(sent().url).toContain('directories=PEPPOL&directories=INFOLINK');
    expect(params().getAll('directoryOrder')).toEqual(['PEPPOL,INFOLINK']);
    expect(sent().url.match(/directoryOrder=/g)).toHaveLength(1);
    expect(params().get('sender')).toBe('example sender');
    expect(params().get('tenantId')).toBe(tenantId);
  });

  it('FR-044: empty documentTypes, directories and directoryOrder send the default and omit the lists', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForAddress({ code: '0007', address: ADDR, documentTypes: [], directories: [], directoryOrder: [] });
    expect(params().getAll('documentTypes')).toEqual(['INVOICE']);
    expect(params().has('directories')).toBe(false);
    expect(params().has('directoryOrder')).toBe(false);
  });

  it('Story 2 #2: a directoryOrder containing TIEKE is sent', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    await client().catalog.routeForAddress({ code: '0007', address: ADDR, directoryOrder: ['TIEKE', 'PEPPOL'] });
    expect(params().getAll('directoryOrder')).toEqual(['TIEKE,PEPPOL']);
  });
});

describe('answers (Story 2 #1, FR-049)', () => {
  it('Story 2 #1, FR-049: the no-match body resolves to an empty selection and nothing throws', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, NO_MATCH));
    const selection = await client().catalog.routeForAddress({ code: '0007', address: ADDR });
    expect(selection.routes).toEqual([]);
    expect('preferredRoute' in selection).toBe(false);
  });

  it('Story 2 #1: a synthetic found route has the same shape as Story 1, unknown fields kept', async () => {
    server = await startServer(pki);
    const route = { directory: 'PEPPOL', address: ADDR, format: 'example-format', code: '0007', infolink: { address: 'infolink-0001', messageType: 'example-type' }, routeNote: 'kept' };
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, { preferredRoute: route, routes: [route], error: null, serverNote: 'kept' }));
    const selection = await client().catalog.routeForAddress({ code: '0007', address: ADDR });
    expect(selection.preferredRoute).toEqual(route);
    expect(selection.routes).toEqual([route]);
    expect(selection['serverNote']).toBe('kept');
  });

  it('FR-028: an answer with a wrong-typed routes field -> schema', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 200, { routes: 'none' }));
    const e = narrow(await rejection(client().catalog.routeForAddress({ code: '0007', address: ADDR })), 'schema');
    expect(e.operation).toBe(OP);
  });
});

describe('errors (FR-047, FR-049)', () => {
  it.each([
    ['a blank address', { code: '0007', address: '  ' }, ['address']],
    ['a code that is not four digits', { code: '00070', address: ADDR }, ['code']],
    ['both identifiers', { code: '0007', address: ADDR, organizationNumber: 'org-0000000001' }, ['address', 'organizationNumber']],
  ])('SC-013: %s -> request_invalid, zero requests (token included)', async (_label, query, fields) => {
    server = await startServer(pki);
    const e = narrow(await rejection(client().catalog.routeForAddress(query as never)), 'request_invalid');
    expect(e.fields.toSorted()).toEqual(fields);
    expect(e.operation).toBe(OP);
    expect(server.requests).toHaveLength(0);
  });

  it('FR-049, D-CATALOG-ICD-CODE: a 400 "Invalid address format error: ICD code not valid" -> bad_request naming code', async () => {
    server = await startServer(pki);
    const message = 'Invalid address format error: ICD code not valid';
    server.route(`GET ${PATH}`, (_q, res) => json(res, 400, { compositeFault: { faults: [{ faultCode: 'EXAMPLE-FAULT-0001', faultMessage: 'generic' }] }, message }));
    const e = narrow(await rejection(client().catalog.routeForAddress({ code: '0007', address: ADDR })), 'bad_request');
    expect(e.fields).toEqual(['code']);
    expect(e.status).toBe(400);
    expect(e.operation).toBe(OP);
  });

  it('FR-049: a 403 is forbidden with the status kept', async () => {
    server = await startServer(pki);
    server.route(`GET ${PATH}`, (_q, res) => json(res, 403, { message: 'Access Denied' }));
    const e = narrow(await rejection(client().catalog.routeForAddress({ code: '0007', address: ADDR })), 'forbidden');
    expect(e.status).toBe(403);
    expect(server.apiRequests()).toHaveLength(1);
  });
});
