// Client and call options and their validation (FR-001, FR-032, FR-035, FR-039, FR-042).
import { BASE_URLS } from './constants.js';
import type { Credentials } from './credentials.js';
import { StralforsError, type StralforsErrorKind } from './errors/error.js';
import type { AttachmentDigest } from './types/omni.js';

/** Options of `createClient`. */
export interface ClientOptions {
  /** picks the base URL */
  environment: 'test' | 'prod';
  /** API user and mTLS material; checked at creation */
  credentials: Credentials;
  /** `https:` base URL override, for tests and mocks */
  baseUrl?: string;
  /** extra trusted CA certificate (PEM), added to the default roots */
  ca?: string | Uint8Array;
  /** per-request timeout; default 30 000 ms */
  timeoutMs?: number;
  /** response size limit; default 4 MB */
  maxBodyBytes?: number;
  /** request size limit for send and validate; off by default */
  maxRequestBytes?: number;
  /** receives one event per call; carries no ids, headers, tokens or bodies */
  onEvent?: (event: RequestEvent) => void;
}

/** Options every operation takes (FR-026, FR-039). */
export interface CallOptions {
  /** aborts the call; a send aborted after its body left reports `outcome: 'unknown'` */
  signal?: AbortSignal;
  /** overrides the client's per-request timeout */
  timeoutMs?: number;
  /** overrides the client's response size limit */
  maxBodyBytes?: number;
}

/** Per-call event for observability (FR-027). */
export interface RequestEvent {
  /** operation name, for example `omni.invoices.send` */
  operation: string;
  /** HTTP method */
  method: string;
  /** HTTP status of the last response, when there was one */
  status?: number;
  /** wall time of the whole call, including a 401 repeat */
  durationMs: number;
  /** set when the call failed */
  errorKind?: StralforsErrorKind;
  /** a 401 was answered with a fresh token and one repeat */
  retried: boolean;
  /** send only: digests of the attachments, as on the receipt or error */
  attachments?: AttachmentDigest[];
}

/** Options with defaults applied. */
export interface ResolvedOptions {
  environment: 'test' | 'prod';
  baseUrl: string;
  timeoutMs: number;
  maxBodyBytes: number;
  maxRequestBytes?: number;
  ca?: string | Uint8Array;
  onEvent?: (event: RequestEvent) => void;
}

const fail = (field: string, operation = 'createClient'): never => {
  throw new StralforsError('config', { operation, field });
};

/** Throws `config` naming `field` unless `v` is undefined or a finite number above zero. */
export function checkPositive(field: string, v: unknown, operation?: string): void {
  if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) fail(field, operation);
}

/** Validates options other than credentials (those go through `loadCredentials`). */
export function resolveOptions(o: Omit<ClientOptions, 'credentials'>): ResolvedOptions {
  const node = (globalThis.process?.versions as { node?: string } | undefined)?.node;
  if (node === undefined || Number.parseInt(node, 10) < 24) fail('runtime');
  if (!Object.hasOwn(BASE_URLS, o.environment)) fail('environment');
  if (o.baseUrl !== undefined && (typeof o.baseUrl !== 'string' || URL.parse(o.baseUrl)?.protocol !== 'https:')) fail('baseUrl');
  for (const f of ['timeoutMs', 'maxBodyBytes', 'maxRequestBytes'] as const) checkPositive(f, o[f]);
  if (o.onEvent !== undefined && typeof o.onEvent !== 'function') fail('onEvent');
  return {
    environment: o.environment,
    baseUrl: (o.baseUrl ?? BASE_URLS[o.environment]).replace(/\/+$/, ''),
    timeoutMs: o.timeoutMs ?? 30_000,
    maxBodyBytes: o.maxBodyBytes ?? 4_194_304,
    ...(o.maxRequestBytes === undefined ? {} : { maxRequestBytes: o.maxRequestBytes }),
    ...(o.ca === undefined ? {} : { ca: o.ca }),
    ...(o.onEvent === undefined ? {} : { onEvent: o.onEvent }),
  };
}
