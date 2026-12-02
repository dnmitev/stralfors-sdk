// OAuth client-credentials token source with a shared cache (FR-002, FR-003, SC-006, research R4).
import type { Dispatcher } from 'undici';
import { z } from 'zod';
import { ENDPOINTS } from '../constants.js';
import { StralforsError } from '../errors/error.js';
import { isList, mapHttpError, rec } from '../errors/map.js';
import { exchange } from './agent.js';

/** An access token; the token text is a private field, invisible to spread, JSON and inspect. */
export class Token {
  /** from the `scope` claim, array or space-separated (FR-003); empty for opaque tokens */
  readonly scopes: readonly string[];
  /** epoch ms, from the `exp` claim or `expires_in` */
  readonly expiresAt: number;
  readonly #access: string;
  constructor(access: string, scopes: string[], expiresAt: number) {
    this.#access = access;
    this.scopes = scopes;
    this.expiresAt = expiresAt;
  }
  /** the access token text, for the Authorization header only */
  bearer(): string {
    return this.#access;
  }
}

export interface TokenSource {
  /** cached token, or the shared in-flight fetch; `signal` aborts only this waiter (FR-026) */
  get(signal?: AbortSignal): Promise<Token>;
  /** drops `token` if it is still the cached one, so a late 401 never evicts its replacement */
  invalidate(token: Token): void;
}

const tokenResponse = z.looseObject({ access_token: z.string().min(1), expires_in: z.number().positive() });

/** Payload claims of a JWT, or undefined for an opaque token; the signature is the API's business. */
function claims(access: string): Record<string, unknown> | undefined {
  try {
    // Stryker disable next-line StringLiteral: any fallback for a missing payload part fails JSON.parse, as '' does
    return rec(JSON.parse(Buffer.from(access.split('.')[1] ?? '', 'base64url').toString('utf8')));
  } catch {
    return undefined;
  }
}

const scopesOf = (v: unknown): string[] =>
  // Stryker disable next-line Regex: /\s/ and /\s+/ differ only by empty pieces, which filter(Boolean) drops
  isList(v) ? v.filter((s): s is string => typeof s === 'string') : typeof v === 'string' ? v.split(/\s+/).filter(Boolean) : [];

export function createTokenSource(o: {
  dispatcher: Dispatcher;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  timeoutMs: number;
  maxBodyBytes: number;
}): TokenSource {
  const operation = 'token';
  let cached: { token: Token; refreshAt: number } | undefined;
  let inflight: Promise<Token> | undefined;

  async function load(): Promise<Token> {
    // D-TOKEN-BASIC, D-TOKEN-GRANT-IGNORED: Basic client credentials plus the standard form body.
    const res = await exchange(o.dispatcher, o.baseUrl + ENDPOINTS.token, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${o.clientId}:${o.clientSecret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      maxBodyBytes: o.maxBodyBytes,
      timeout: AbortSignal.timeout(o.timeoutMs),
      operation,
    });
    if ([400, 401, 403].includes(res.status)) throw new StralforsError('auth', { operation, status: res.status, rawBody: res.body });
    if (res.status !== 200) throw mapHttpError(res, { operation });
    let json: unknown;
    try {
      json = JSON.parse(res.body);
    } catch {
      // reported as a schema error below
    }
    const parsed = tokenResponse.safeParse(json);
    if (!parsed.success) throw new StralforsError('schema', { operation, status: res.status, paths: parsed.error.issues.map((i) => i.path.join('.')) });
    const { access_token: access, expires_in: expiresIn } = parsed.data;
    const c = claims(access);
    const now = Date.now();
    const exp = Number(c?.['exp']) * 1000;
    // a missing exp is NaN and an exp already past means clock skew: both fall back to expires_in
    const expiresAt = exp > now ? exp : now + expiresIn * 1000;
    const token = new Token(access, scopesOf(c?.['scope']), expiresAt);
    // refresh margin min(60 s, lifetime / 2) keeps short-lived tokens cacheable
    cached = { token, refreshAt: expiresAt - Math.min(60_000, (expiresAt - now) / 2) };
    return token;
  }

  return {
    get(signal) {
      if (cached && Date.now() < cached.refreshAt) return Promise.resolve(cached.token);
      if (signal?.aborted) return Promise.reject(new StralforsError('cancelled', { operation }));
      const shared = (inflight ??= load().finally(() => (inflight = undefined)));
      if (!signal) return shared;
      return new Promise<Token>((resolve, reject) => {
        const onAbort = () => reject(new StralforsError('cancelled', { operation }));
        signal.addEventListener('abort', onAbort);
        shared.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
      });
    },
    invalidate(token) {
      if (cached?.token === token) cached = undefined;
    },
  };
}
