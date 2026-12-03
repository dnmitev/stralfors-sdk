import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTokenSource } from '../../src/transport/token.ts';
import { narrow } from '../helpers/kinds.ts';
import { fakeJwt } from '../helpers/server.ts';

const ORIGIN = 'https://auth.example.com';
const T0 = new Date('2030-01-01T00:00:00Z').getTime();
const clientId = `client-${randomUUID()}`;
const clientSecret = `secret-${randomUUID()}`;

let agent: MockAgent;
const source = () => createTokenSource({ dispatcher: agent, baseUrl: ORIGIN, clientId, clientSecret, timeoutMs: 30_000, maxBodyBytes: 4_194_304 });

interface Seen { headers: Record<string, string>; body: string }
/** Scripts the token endpoint; returns the requests it received. */
const tokenEndpoint = (reply: () => { statusCode: number; data: unknown }, opts: { times?: number; delayMs?: number } = {}) => {
  const seen: Seen[] = [];
  const scope = agent
    .get(ORIGIN)
    .intercept({ path: '/v1/oidc/token', method: 'POST' })
    .reply((o) => {
      seen.push({ headers: Object.fromEntries(Object.entries(o.headers as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v])), body: String(o.body) });
      const r = reply();
      return { statusCode: r.statusCode, data: typeof r.data === 'string' ? r.data : JSON.stringify(r.data), responseOptions: { headers: { 'content-type': 'application/json' } } };
    });
  if (opts.delayMs) scope.delay(opts.delayMs);
  scope.times(opts.times ?? 1);
  return seen;
};
const jwtReply = (claims: Record<string, unknown>, expiresIn = 3600) => () => ({
  statusCode: 200,
  data: { access_token: fakeJwt({ jti: randomUUID(), ...claims }), token_type: 'Bearer', expires_in: expiresIn },
});

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});
afterEach(async () => {
  vi.useRealTimers();
  await agent.close();
});

describe('token source', () => {
  it('D-TOKEN-BASIC: authenticates with HTTP Basic client credentials', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a' }));
    await source().get();
    expect(seen[0]!.headers['authorization']).toBe(`Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`);
  });

  it('D-TOKEN-GRANT-IGNORED: sends a grant_type=client_credentials form body', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a' }));
    await source().get();
    expect(seen[0]!.headers['content-type']).toMatch(/^application\/x-www-form-urlencoded/);
    expect(new URLSearchParams(seen[0]!.body).get('grant_type')).toBe('client_credentials');
  });

  it('FR-003 D-TOKEN-SCOPES: scope claim as array -> scopes', async () => {
    tokenEndpoint(jwtReply({ scope: ['apiomni.read', 'apiomni.write'] }));
    expect((await source().get()).scopes).toEqual(['apiomni.read', 'apiomni.write']);
  });

  it('FR-003 D-TOKEN-SCOPES: scope claim as space-separated string -> scopes', async () => {
    tokenEndpoint(jwtReply({ scope: 'apiomni.read  channellookup.read' }));
    expect((await source().get()).scopes).toEqual(['apiomni.read', 'channellookup.read']);
  });

  it('FR-002: expiresAt comes from the exp claim', async () => {
    const exp = T0 / 1000 + 1800;
    tokenEndpoint(jwtReply({ scope: 'a', exp }, 3600));
    expect((await source().get()).expiresAt).toBe(exp * 1000);
  });

  it('FR-003 D-TOKEN-SCOPES: opaque token -> no scopes, expiresAt from expires_in', async () => {
    tokenEndpoint(() => ({ statusCode: 200, data: { access_token: `opaque-${randomUUID()}`, token_type: 'Bearer', expires_in: 900 } }));
    const t = await source().get();
    expect({ scopes: t.scopes, expiresAt: t.expiresAt }).toEqual({ scopes: [], expiresAt: T0 + 900_000 });
  });

  it('FR-002: a valid token is reused', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { times: 2 });
    const s = source();
    const a = await s.get();
    expect(await s.get()).toBe(a);
    expect(seen).toHaveLength(1);
  });

  it('FR-002: token is renewed once inside the 60 s refresh margin', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { times: 3 });
    const s = source();
    await s.get();
    vi.setSystemTime(T0 + 3_539_000);
    await s.get();
    expect(seen).toHaveLength(1);
    vi.setSystemTime(T0 + 3_541_000);
    await s.get();
    expect(seen).toHaveLength(2);
  });

  it('FR-002: short-lived token uses half its lifetime as refresh margin', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 60 }, 60), { times: 3 });
    const s = source();
    await s.get();
    vi.setSystemTime(T0 + 29_000);
    await s.get();
    expect(seen).toHaveLength(1);
    vi.setSystemTime(T0 + 31_000);
    await s.get();
    expect(seen).toHaveLength(2);
  });

  it('FR-002: invalidate evicts the rejected token so the next get fetches a new one', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { times: 2 });
    const s = source();
    const a = await s.get();
    s.invalidate(a);
    const b = await s.get();
    expect(b).not.toBe(a);
    expect(seen).toHaveLength(2);
  });

  it('FR-002: invalidating an older token keeps the current one', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { times: 3 });
    const s = source();
    const a = await s.get();
    s.invalidate(a);
    const b = await s.get();
    s.invalidate(a);
    expect(await s.get()).toBe(b);
    expect(seen).toHaveLength(2);
  });

  it.each([400, 401, 403])('D-TOKEN-BASIC: token endpoint %i -> auth', async (statusCode) => {
    tokenEndpoint(() => ({ statusCode, data: { error: 'invalid_client' } }));
    const e = await source().get().catch((x: unknown) => x);
    expect(narrow(e, 'auth').status).toBe(statusCode);
  });

  it('FR-026: token fetch survives one waiter aborting', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { delayMs: 50, times: 2 });
    const s = source();
    const ac = new AbortController();
    const first = s.get(ac.signal).catch((x: unknown) => x);
    const second = s.get();
    ac.abort();
    narrow(await first, 'cancelled');
    expect((await second).scopes).toEqual(['a']);
    expect(seen).toHaveLength(1);
  });

  it('SC-006: concurrent callers share one token request', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { delayMs: 20, times: 2 });
    const s = source();
    const tokens = await Promise.all(Array.from({ length: 20 }, () => s.get()));
    expect(new Set(tokens).size).toBe(1);
    expect(seen).toHaveLength(1);
  });

  it('FR-028: token body that is not JSON -> schema', async () => {
    tokenEndpoint(() => ({ statusCode: 200, data: 'not json {' }));
    const e = narrow(await source().get().catch((x: unknown) => x), 'schema');
    expect(e.operation).toBe('token');
  });

  it('FR-028: token body without access_token and expires_in -> schema naming both paths', async () => {
    tokenEndpoint(() => ({ statusCode: 200, data: { token_type: 'Bearer' } }));
    const e = narrow(await source().get().catch((x: unknown) => x), 'schema');
    expect([...e.paths].toSorted()).toEqual(['access_token', 'expires_in']);
  });

  it('FR-028: empty access_token -> schema', async () => {
    tokenEndpoint(() => ({ statusCode: 200, data: { access_token: '', token_type: 'Bearer', expires_in: 3600 } }));
    expect(narrow(await source().get().catch((x: unknown) => x), 'schema').paths).toEqual(['access_token']);
  });

  it('FR-024: token endpoint 500 -> upstream (retryable)', async () => {
    tokenEndpoint(() => ({ statusCode: 500, data: { message: 'boom' } }));
    const e = narrow(await source().get().catch((x: unknown) => x), 'upstream');
    expect({ status: e.status, retryable: e.retryable }).toEqual({ status: 500, retryable: true });
  });

  it.each([
    [401, 'auth'],
    [500, 'upstream'],
  ] as const)('FR-025: token endpoint %i error carries operation token', async (statusCode, kind) => {
    tokenEndpoint(() => ({ statusCode, data: {} }));
    expect(narrow(await source().get().catch((x: unknown) => x), kind).operation).toBe('token');
  });

  it.each([
    ['equal to now', 0],
    ['before now', -10],
  ])('FR-002: exp %s -> expiresAt from expires_in', async (_label, offset) => {
    tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + offset }, 900));
    expect((await source().get()).expiresAt).toBe(T0 + 900_000);
  });

  it('FR-002: get exactly at the refresh boundary fetches a new token', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a', exp: T0 / 1000 + 3600 }), { times: 2 });
    const s = source();
    const a = await s.get();
    vi.setSystemTime(T0 + 3_540_000);
    expect(await s.get()).not.toBe(a);
    expect(seen).toHaveLength(2);
  });

  it('FR-026: already-aborted signal -> cancelled without a token request', async () => {
    const seen = tokenEndpoint(jwtReply({ scope: 'a' }));
    const e = narrow(await source().get(AbortSignal.abort()).catch((x: unknown) => x), 'cancelled');
    expect(e.operation).toBe('token');
    expect(seen).toHaveLength(0);
  });

  it('SC-004: token text is absent from JSON, spread and inspect', async () => {
    const access = fakeJwt({ scope: 'a', jti: randomUUID() });
    tokenEndpoint(() => ({ statusCode: 200, data: { access_token: access, token_type: 'Bearer', expires_in: 3600 } }));
    const t = await source().get();
    expect(t.bearer()).toBe(access);
    const text = JSON.stringify(t) + JSON.stringify({ ...t }) + inspect(t, { showHidden: true, depth: 10 }) + String(t);
    expect(text).not.toContain(access);
  });
});
