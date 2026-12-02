// Request pipeline: token, timeout, size limit, single 401 replay, error mapping, events, response
// schema (FR-002, FR-010, FR-027, FR-028, FR-039, research R1, R2, R5).
import type { z } from 'zod';
import type { CallOptions, RequestEvent } from '../config.js';
import { checkPositive } from '../config.js';
import { loadCredentials, type Credentials } from '../credentials.js';
import { StralforsError, isStralforsError, type StralforsErrorKind } from '../errors/error.js';
import { mapHttpError } from '../errors/map.js';
import { createAgent, exchange } from './agent.js';
import { createTokenSource } from './token.js';

export interface TransportOptions {
  baseUrl: string;
  credentials: Credentials;
  ca?: string | Uint8Array;
  timeoutMs: number;
  maxBodyBytes: number;
  onEvent?: (event: RequestEvent) => void;
}

export interface TransportRequest<T> {
  operation: string;
  method: 'GET' | 'PUT' | 'POST';
  /** path on the base URL, query included */
  path: string;
  /** sent as JSON */
  body?: unknown;
  /** lenient response schema; a mismatch is `schema` naming paths only (FR-028) */
  schema?: z.ZodType<T>;
  /** agreement id the call used, for `agreement_not_found` */
  actionId?: string;
}

export interface Transport {
  request<T = unknown>(req: TransportRequest<T>, opts?: CallOptions): Promise<T>;
  /** scopes of the cached token, fetching one if none is cached (FR-003) */
  scopes(signal?: AbortSignal): Promise<string[]>;
  close(): Promise<void>;
}

// 401 replay table (contracts/public-api.md): every GET plus these writes, which create nothing.
// Send is never repeated; anything not listed fails closed.
const REPLAYABLE = new Set([
  'omni.invoices.validate',
  'omni.letters.validate',
  'lookup.start',
  'lookup.startExtended',
]);

/** Parses a 2xx body; a JSON string that encodes an object or array is unwrapped (D-OMNI-DOUBLE-ENCODED). */
function parseBody(text: string): unknown {
  if (text === '') return undefined;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return text;
  }
  if (typeof v !== 'string') return v;
  try {
    const inner: unknown = JSON.parse(v);
    return typeof inner === 'object' && inner !== null ? inner : v;
  } catch {
    return v;
  }
}

export function createTransport(o: TransportOptions): Transport {
  const creds = loadCredentials(o.credentials);
  const dispatcher = createAgent(creds, o.ca);
  const tokens = createTokenSource({ dispatcher, baseUrl: o.baseUrl, clientId: creds.clientId, clientSecret: creds.clientSecret, timeoutMs: o.timeoutMs, maxBodyBytes: o.maxBodyBytes });

  const emit = (e: RequestEvent) => {
    try {
      o.onEvent?.(e);
    } catch {
      // a failing hook must not change the call's result
    }
  };

  async function call<T>(req: TransportRequest<T>, opts: CallOptions, ev: { status?: number; retried: boolean }): Promise<T> {
    const { operation } = req;
    checkPositive('timeoutMs', opts.timeoutMs, operation);
    checkPositive('maxBodyBytes', opts.maxBodyBytes, operation);
    let body: string | undefined;
    try {
      body = req.body === undefined ? undefined : JSON.stringify(req.body);
    } catch {
      // BigInt or a cycle: nothing was sent, not even the token request
      throw new StralforsError('request_invalid', { operation, fields: [], ...(operation.endsWith('.send') ? { outcome: 'not_sent' } : {}) });
    }
    const timeout = AbortSignal.timeout(opts.timeoutMs ?? o.timeoutMs);
    const waiter = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
    const replayable = req.method === 'GET' || REPLAYABLE.has(operation);
    for (;;) {
      const token = await tokens.get(waiter).catch((e: unknown) => {
        // the waiter's own abort: report it as the call's timeout or cancellation
        if (isStralforsError(e) && e.kind === 'cancelled' && !opts.signal?.aborted) throw new StralforsError('timeout', { operation });
        throw e;
      });
      const res = await exchange(dispatcher, o.baseUrl + req.path, {
        method: req.method,
        headers: {
          authorization: `Bearer ${token.bearer()}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body }),
        maxBodyBytes: opts.maxBodyBytes ?? o.maxBodyBytes,
        timeout,
        signal: opts.signal,
        operation,
      });
      ev.status = res.status;
      if (res.status === 401 && replayable && !ev.retried) {
        tokens.invalidate(token);
        ev.retried = true;
        continue;
      }
      if (res.status === 401) tokens.invalidate(token);
      if (res.status < 200 || res.status > 299) {
        throw mapHttpError(res, { operation, ...(req.actionId === undefined ? {} : { actionId: req.actionId }) });
      }
      const value = parseBody(res.body);
      if (!req.schema) return value as T;
      const parsed = req.schema.safeParse(value);
      if (parsed.success) return parsed.data;
      throw new StralforsError('schema', { operation, status: res.status, paths: [...new Set(parsed.error.issues.map((i) => i.path.join('.')))] });
    }
  }

  return {
    async request(req, opts = {}) {
      const started = performance.now();
      const ev: { status?: number; retried: boolean } = { retried: false };
      let errorKind: StralforsErrorKind | undefined;
      try {
        return await call(req, opts, ev);
      } catch (e) {
        const err = isStralforsError(e) ? e : new StralforsError('upstream', { operation: req.operation });
        errorKind = err.kind;
        throw err;
      } finally {
        emit({
          operation: req.operation,
          method: req.method,
          ...(ev.status === undefined ? {} : { status: ev.status }),
          durationMs: performance.now() - started,
          ...(errorKind === undefined ? {} : { errorKind }),
          retried: ev.retried,
        });
      }
    },
    scopes: async (signal) => [...(await tokens.get(signal)).scopes],
    close: () => dispatcher.close(),
  };
}
