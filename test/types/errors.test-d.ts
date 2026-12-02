import { describe, expectTypeOf, it } from 'vitest';
import { isStralforsError, type StralforsErrorKind, type Violation } from '../../src/index.js';

declare const caught: unknown;

describe('error types', () => {
  it('FR-024: StralforsErrorKind is the documented closed union', () => {
    expectTypeOf<StralforsErrorKind>().toEqualTypeOf<
      | 'config' | 'tls' | 'auth' | 'forbidden' | 'agreement_not_found' | 'route_not_found' | 'bad_request'
      | 'validation_failed' | 'conflict' | 'rate_limited' | 'upstream' | 'timeout' | 'too_large' | 'schema'
      | 'token_format' | 'request_invalid' | 'not_dry_run' | 'cancelled'
    >();
  });

  it('FR-031: isStralforsError narrows unknown to an error with common fields', () => {
    if (!isStralforsError(caught)) return;
    expectTypeOf(caught.kind).toEqualTypeOf<StralforsErrorKind>();
    expectTypeOf(caught.retryable).toEqualTypeOf<boolean>();
    expectTypeOf(caught.operation).toEqualTypeOf<string>();
    expectTypeOf(caught.status).toEqualTypeOf<number | undefined>();
    expectTypeOf(caught.traceId).toEqualTypeOf<string | undefined>();
    expectTypeOf(caught).toExtend<Error>();
  });

  it("FR-031: outcome is 'not_sent' | 'unknown'", () => {
    if (!isStralforsError(caught)) return;
    expectTypeOf(caught.outcome).toEqualTypeOf<'not_sent' | 'unknown' | undefined>();
  });

  it('FR-031: validation_failed narrows to violations', () => {
    if (!isStralforsError(caught) || caught.kind !== 'validation_failed') return;
    expectTypeOf(caught.violations).toExtend<readonly Violation[]>();
    expectTypeOf(caught.violations[0]!.path).toEqualTypeOf<string>();
    expectTypeOf(caught.violations[0]!.criteria).toExtend<readonly string[]>();
  });

  it('FR-031: bad_request narrows to fields', () => {
    if (!isStralforsError(caught) || caught.kind !== 'bad_request') return;
    expectTypeOf(caught.fields).toExtend<readonly string[]>();
  });

  it('FR-031: request_invalid narrows to fields', () => {
    if (!isStralforsError(caught) || caught.kind !== 'request_invalid') return;
    expectTypeOf(caught.fields).toExtend<readonly string[]>();
  });

  it('FR-031: rate_limited narrows to retryAfterMs', () => {
    if (!isStralforsError(caught) || caught.kind !== 'rate_limited') return;
    expectTypeOf(caught.retryAfterMs).toEqualTypeOf<number | undefined>();
  });

  it('FR-031: schema narrows to paths', () => {
    if (!isStralforsError(caught) || caught.kind !== 'schema') return;
    expectTypeOf(caught.paths).toExtend<readonly string[]>();
  });

  it('FR-031: config narrows to field', () => {
    if (!isStralforsError(caught) || caught.kind !== 'config') return;
    expectTypeOf(caught.field).toExtend<string | undefined>();
  });

  it('FR-031: kind-specific fields are absent on other kinds', () => {
    if (!isStralforsError(caught) || caught.kind !== 'timeout') return;
    expectTypeOf(caught).not.toHaveProperty('violations');
    expectTypeOf(caught).not.toHaveProperty('retryAfterMs');
    expectTypeOf(caught).not.toHaveProperty('paths');
    expectTypeOf(caught).not.toHaveProperty('fields');
  });
});
