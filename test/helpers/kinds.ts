// Documented error kinds and their retryable flag (contracts/errors.md, FR-024, FR-025).
export const KINDS = {
  config: false,
  tls: false,
  auth: false,
  forbidden: false,
  agreement_not_found: false,
  route_not_found: false,
  bad_request: false,
  validation_failed: false,
  conflict: false,
  rate_limited: true,
  upstream: true,
  timeout: true,
  too_large: false,
  schema: false,
  token_format: false,
  request_invalid: false,
  not_dry_run: false,
  cancelled: false,
} as const;

export type Kind = keyof typeof KINDS;
export const KIND_LIST = Object.keys(KINDS) as Kind[];

import { isStralforsError } from '../../src/index.js';

/** The error union `isStralforsError` narrows to. */
export type AnyError = typeof isStralforsError extends (e: unknown) => e is infer T ? T : never;

/** Asserts `e` is an SDK error of `kind` and returns it narrowed to that kind's fields. */
export function narrow<K extends Kind>(e: unknown, kind: K): Extract<AnyError, { kind: K }> {
  if (!isStralforsError(e)) throw new Error(`expected a StralforsError of kind ${kind}, got ${String(e)}`);
  if (e.kind !== kind) throw new Error(`expected kind ${kind}, got ${e.kind}`);
  return e as Extract<AnyError, { kind: K }>;
}
