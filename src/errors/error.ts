// The SDK's single error type (contracts/errors.md, research R9, constitution III).
import { inspect } from 'node:util';
import type { AttachmentDigest } from '../types/omni.js';

/** Stable error kinds; adding one is a minor release, renaming or removing one is major. */
export type StralforsErrorKind =
  | 'config' | 'tls' | 'auth' | 'forbidden' | 'agreement_not_found' | 'route_not_found' | 'bad_request'
  | 'validation_failed' | 'conflict' | 'rate_limited' | 'upstream' | 'timeout' | 'too_large' | 'schema'
  | 'token_format' | 'request_invalid' | 'not_dry_run' | 'cancelled';

/** Fixed message and retryable flag per kind (FR-024, FR-025). */
const KINDS: Record<StralforsErrorKind, readonly [message: string, retryable: boolean]> = {
  config: ['Invalid client options or credentials.', false],
  tls: ['TLS connection failed; check the client certificate and the trusted server certificate.', false],
  auth: ['Authentication failed.', false],
  forbidden: ['Access denied.', false],
  agreement_not_found: ['Agreement not found.', false],
  route_not_found: ['Route not found.', false],
  bad_request: ['The request could not be read by the API.', false],
  validation_failed: ['The document failed validation.', false],
  conflict: ['Conflict: the consignment id was already received.', false],
  rate_limited: ['Rate limit reached.', true],
  upstream: ['The API failed or the connection was lost.', true],
  timeout: ['The request timed out.', true],
  too_large: ['The response exceeded the size limit.', false],
  schema: ['The response did not have the expected shape.', false],
  token_format: ['The access token is not a readable JWT.', false],
  request_invalid: ['The request failed a local check.', false],
  not_dry_run: ['The validate answer does not prove a dry run.', false],
  cancelled: ['The request was cancelled.', false],
};

/** Every documented error kind. */
export const ERROR_KINDS: readonly StralforsErrorKind[] = Object.freeze(Object.keys(KINDS) as StralforsErrorKind[]);

/** One rule violation reported by a server dry run (composite fault). */
export interface Violation {
  /** rule id, without the leading `#` */
  ruleId?: string | undefined;
  /** channel tag the rule belongs to */
  tag?: string | undefined;
  /** JSON path of the offending field */
  path: string;
  /** vendor rule text, engine exception text removed */
  criteria: string[];
  /** the vendor's rule engine failed on this rule */
  serverFault?: true | undefined;
}

/** Fields every SDK error carries. */
export interface StralforsErrorBase<K extends StralforsErrorKind = StralforsErrorKind> extends Error {
  /** always `'StralforsError'` */
  readonly name: 'StralforsError';
  /** stable error kind; branch on this, never on `message` */
  readonly kind: K;
  /** operation name, for example `omni.invoices.send` */
  readonly operation: string;
  /** HTTP status when there was a response */
  readonly status?: number | undefined;
  /** trace id from a problem-details body */
  readonly traceId?: string | undefined;
  /** true when the same call may succeed later (FR-025) */
  readonly retryable: boolean;
  /** whether the request reached the API; set on errors thrown by `send` (FR-009) */
  readonly outcome?: 'not_sent' | 'unknown' | undefined;
  /** digests of the body's embedded attachments; set on errors thrown by `send` (FR-009) */
  readonly attachments?: readonly AttachmentDigest[] | undefined;
  /** raw vendor detail text; non-enumerable, may hold identity data */
  readonly detail?: string;
  /** raw response body; non-enumerable, may hold identity data */
  readonly rawBody?: string;
}

/** Kind-specific fields. */
export interface StralforsErrorDetails {
  /** option or credential field that failed, never its value */
  config: {
    /** option path, for example `credentials.cert`; `client` after `close()` */
    readonly field?: string;
  };
  /** the agreement (`actionId`) is unknown to the API */
  agreement_not_found: {
    /** agreement id the call used; non-enumerable */
    readonly actionId?: string | undefined;
  };
  /** the API could not bind the request body */
  bad_request: {
    /** binding-error field names (`$.` stripped) */
    readonly fields: readonly string[];
    /** raw problem-details `errors` map; non-enumerable */
    readonly errors?: Readonly<Record<string, unknown>>;
  };
  /** the server dry run or send rejected the document */
  validation_failed: {
    /** one entry per failed rule */
    readonly violations: readonly Violation[];
    /** raw composite faults; non-enumerable */
    readonly faults?: readonly unknown[];
  };
  /** HTTP 429 */
  rate_limited: {
    /** from `Retry-After` (delta-seconds or HTTP date); absent when missing or unreadable */
    readonly retryAfterMs?: number | undefined;
  };
  /** the response did not match the expected shape */
  schema: {
    /** paths that did not match; never values */
    readonly paths: readonly string[];
  };
  /** a local check failed before any request */
  request_invalid: {
    /** paths of the failing fields, never values */
    readonly fields: readonly string[];
  };
}

/** An SDK error; narrow by `kind` to reach kind-specific fields. */
export type StralforsError<K extends StralforsErrorKind = StralforsErrorKind> = K extends keyof StralforsErrorDetails
  ? StralforsErrorBase<K> & StralforsErrorDetails[K]
  : StralforsErrorBase<K>;

/** Constructor arguments: safe fields plus raw vendor payloads (stored non-enumerable). */
export type StralforsErrorInit<K extends StralforsErrorKind = StralforsErrorKind> = {
  /** operation name, for example `omni.invoices.send` */
  operation: string;
  /** HTTP status when there was a response */
  status?: number | undefined;
  /** trace id from a problem-details body */
  traceId?: string | undefined;
  /** whether a send reached the API */
  outcome?: 'not_sent' | 'unknown' | undefined;
  /** raw composite faults; stored non-enumerable */
  faults?: readonly unknown[];
  /** raw problem-details `errors` map; stored non-enumerable */
  errors?: Readonly<Record<string, unknown>>;
  /** raw vendor detail text; stored non-enumerable */
  detail?: string;
  /** agreement id the call used; stored non-enumerable */
  actionId?: string | undefined;
  /** raw response body; stored non-enumerable */
  rawBody?: string;
} & (K extends keyof StralforsErrorDetails ? Omit<StralforsErrorDetails[K], 'faults' | 'errors' | 'actionId'> : unknown);

/** Constructor of `StralforsError`. Use {@link isStralforsError}, not `instanceof`, to recognise errors. */
export interface StralforsErrorConstructor {
  new <K extends StralforsErrorKind>(kind: K, init: StralforsErrorInit<K>): StralforsError<K>;
  /** shared prototype of every SDK error */
  readonly prototype: StralforsError;
}

// Stryker disable next-line StringLiteral: the key is shared across builds; one build cannot observe its text
const BRAND = Symbol.for('stralfors-sdk.error');
const RAW = ['faults', 'errors', 'detail', 'actionId', 'rawBody'] as const;
const SAFE = ['operation', 'status', 'traceId', 'outcome', 'attachments', 'field', 'fields', 'violations', 'retryAfterMs', 'paths'] as const;

class ErrorImpl extends Error {
  declare readonly kind: StralforsErrorKind;
  declare readonly retryable: boolean;

  constructor(kind: StralforsErrorKind, init: Record<string, unknown>) {
    const [message, retryable] = KINDS[kind];
    super(message);
    Object.assign(this, { kind, retryable });
    for (const k of SAFE) if (init[k] !== undefined) Object.assign(this, { [k]: init[k] });
    for (const k of RAW) Object.defineProperty(this, k, { value: init[k], enumerable: false });
  }

  toJSON(): Record<string, unknown> {
    const out: Record<string, unknown> = { name: this.name, kind: this.kind, message: this.message, retryable: this.retryable };
    for (const k of SAFE) out[k] = (this as Record<string, unknown>)[k];
    return out;
  }

  [inspect.custom](_depth: number, opts: object): string {
    return `${this.stack} ${inspect(this.toJSON(), opts)}`;
  }
}
Object.defineProperty(ErrorImpl.prototype, 'name', { value: 'StralforsError' });
Object.defineProperty(ErrorImpl.prototype, BRAND, { value: true });

/**
 * The SDK's error class. Every operation throws only this type; narrow with {@link isStralforsError}
 * and `kind`. Messages are fixed per kind and never contain ids or payload values.
 */
export const StralforsError = ErrorImpl as unknown as StralforsErrorConstructor;

/** True for an SDK error from any copy of this package (ESM or CommonJS build, FR-032). */
export function isStralforsError(e: unknown): e is StralforsError {
  return (e as Record<symbol, unknown> | null | undefined)?.[BRAND] === true;
}
