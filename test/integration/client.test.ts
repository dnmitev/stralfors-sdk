// Client lifecycle through the public API: scopes, credential swap, close, bad certificates
// (Story 1 #5, Story 1 Independent Test, FR-001, FR-003, FR-004).
import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient, type Credentials, type StralforsClient } from '../../src/index.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { fakeJwt, json, startServer, type TestServer } from '../helpers/server.ts';

const API_INFO = '/rest/outputmanagement/apiomni/v2/apiinfo';

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const creds = (pair: Pki['client'] = pki.client): Credentials => ({
  clientId: `client-${randomUUID()}`,
  clientSecret: `secret-${randomUUID()}`,
  cert: pair.cert,
  key: pair.key,
  passphrase: pair.passphrase,
});
const client = (credentials: Credentials = creds()) => {
  const c = createClient({ environment: 'test', baseUrl: server.url, ca: pki.ca, timeoutMs: 5_000, credentials });
  open.push(c);
  return c;
};
const fail = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
};
const rejection = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);
const basicUser = (i: number) =>
  Buffer.from(String(server.tokenRequests()[i]!.headers['authorization']).slice('Basic '.length), 'base64').toString('utf8').split(':')[0];
const tokenWithScope = (scope: unknown) => (_q: unknown, res: ServerResponse) =>
  json(res, 200, { access_token: fakeJwt({ scope, exp: Math.floor(Date.now() / 1000) + 3600 }), token_type: 'Bearer', expires_in: 3600 });

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})));
});

describe('scopes', () => {
  it('Story 1 #5, FR-003: scope claim as a space-separated string', async () => {
    server = await startServer(pki, { token: tokenWithScope('apiomni.read lookup.read') });
    await expect(client().scopes()).resolves.toEqual(['apiomni.read', 'lookup.read']);
  });

  it('Story 1 #5, FR-003, D-TOKEN-SCOPES: scope claim as an array', async () => {
    server = await startServer(pki, { token: tokenWithScope(['apiomni.read', 'lookup.read']) });
    await expect(client().scopes()).resolves.toEqual(['apiomni.read', 'lookup.read']);
  });

  it('Story 1 #5: scopes() fetches a token when none is cached, then reuses it', async () => {
    server = await startServer(pki);
    const c = client();
    await c.scopes();
    await c.scopes();
    expect(server.tokenRequests()).toHaveLength(1);
  });
});

describe('setCredentials', () => {
  it('FR-004: a swap mid-call does not fail the in-flight call; later calls use the new credentials', async () => {
    server = await startServer(pki);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let n = 0;
    server.route(`GET ${API_INFO}`, async (_q, res) => {
      if (n++ === 0) await held;
      json(res, 200, { status: 'active' });
    });
    const first = creds();
    const second = creds();
    const c = client(first);
    const inflight = c.omni.apiInfo();
    while (server.apiRequests().length === 0) await new Promise((r) => setTimeout(r, 5));
    c.setCredentials(second);
    release();
    await expect(inflight).resolves.toMatchObject({ status: 'active' });
    await c.omni.apiInfo();
    expect(server.tokenRequests().map((_r, i) => basicUser(i))).toEqual([first.clientId, second.clientId]);
  });

  it('FR-004: an idle replaced pool is closed at the swap', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { status: 'active' }));
    const c = client();
    await c.omni.apiInfo();
    expect(server.connections()).toBeGreaterThan(0);
    c.setCredentials(creds());
    await vi.waitFor(() => expect(server.connections()).toBe(0));
  });

  it('FR-004: a busy replaced pool is closed once its last in-flight call settles', async () => {
    server = await startServer(pki);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    server.route(`GET ${API_INFO}`, async (_q, res) => {
      await held;
      json(res, 200, { status: 'active' });
    });
    const c = client();
    const inflight = c.omni.apiInfo();
    while (server.apiRequests().length === 0) await new Promise((r) => setTimeout(r, 5));
    c.setCredentials(creds());
    release();
    await expect(inflight).resolves.toMatchObject({ status: 'active' });
    await vi.waitFor(() => expect(server.connections()).toBe(0));
  });

  it('FR-004: invalid replacement credentials -> config, and the client keeps working', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { status: 'active' }));
    const c = client();
    expect(narrow(fail(() => c.setCredentials({ ...creds(), clientSecret: '' })), 'config').kind).toBe('config');
    await expect(c.omni.apiInfo()).resolves.toMatchObject({ status: 'active' });
  });
});

describe('setCredentials errors', () => {
  it("FR-004: invalid replacement credentials -> config with operation 'setCredentials'", async () => {
    server = await startServer(pki);
    const e = narrow(fail(() => client().setCredentials({ ...creds(), clientSecret: '' })), 'config');
    expect({ operation: e.operation, field: e.field }).toEqual({ operation: 'setCredentials', field: 'credentials.clientSecret' });
  });
});

describe('close', () => {
  it('Story 1: close() closes the pool; later calls reject without reaching the server', async () => {
    server = await startServer(pki);
    server.route(`GET ${API_INFO}`, (_q, res) => json(res, 200, { status: 'active' }));
    const c = client();
    await c.omni.apiInfo();
    await c.close();
    const before = server.requests.length;
    const e = narrow(await rejection(c.omni.apiInfo()), 'config');
    expect(e.field).toBe('client');
    expect(server.requests.length).toBe(before);
  });

  it('Story 1: setCredentials after close() -> config with field client', async () => {
    server = await startServer(pki);
    const c = client();
    await c.close();
    expect(narrow(fail(() => c.setCredentials(creds())), 'config').field).toBe('client');
  });
});

describe('bad certificate (Story 1 Independent Test)', () => {
  it('FR-001: a certificate from an untrusted CA -> tls on the first call', async () => {
    server = await startServer(pki);
    const e = await rejection(client(creds(pki.foreignClient)).omni.apiInfo());
    narrow(e, 'tls');
    expect(server.requests).toHaveLength(0);
  });

  it('FR-001: an expired certificate -> config at createClient', async () => {
    server = await startServer(pki);
    const e = narrow(fail(() => client(creds(pki.expiredClient))), 'config');
    expect(e.kind).toBe('config');
  });
});
