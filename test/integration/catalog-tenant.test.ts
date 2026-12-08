// tenantId and sender are optional pass-through values for both catalog operations
// (FR-044, FR-047, D-CATALOG-TENANT-OPTIONAL). All values are synthetic.
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const NO_MATCH = { preferredRoute: null, routes: [], error: null };
const CASES = [
  ['routeForOrganization', '/rest/edi/v1/catalog/routeselector/companies', { organizationNumber: 'org-0000000001' }],
  ['routeForAddress', '/rest/edi/v1/catalog/routeselector/addresses', { address: 'example.com:0000' }],
] as const;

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
const params = () => new URL(server.apiRequests()[0]!.url, 'https://x').searchParams;

beforeAll(async () => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe.each(CASES)('%s', (op, path, target) => {
  it(`FR-044, FR-047, D-CATALOG-TENANT-OPTIONAL: ${op} with KIVRA and no tenantId or sender sends neither and resolves`, async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 200, NO_MATCH));
    const selection = await client().catalog[op]({ code: '0007', ...target, directories: ['KIVRA'] } as never);
    expect(selection.routes).toEqual([]);
    expect(params().getAll('directories')).toEqual(['KIVRA']);
    expect(params().has('tenantId')).toBe(false);
    expect(params().has('sender')).toBe(false);
  });

  it(`FR-044, FR-047, D-CATALOG-TENANT-OPTIONAL: ${op} passes a supplied tenantId and sender through unchecked`, async () => {
    server = await startServer(pki);
    server.route(`GET ${path}`, (_q, res) => json(res, 200, NO_MATCH));
    const tenantId = `not-a-uuid-${randomUUID()}`;
    await client().catalog[op]({ code: '0007', ...target, directories: ['KIVRA'], sender: ' example sender ', tenantId } as never);
    expect(params().get('tenantId')).toBe(tenantId);
    expect(params().get('sender')).toBe(' example sender ');
  });
});
