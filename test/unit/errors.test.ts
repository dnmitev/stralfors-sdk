import { inspect } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_KINDS, StralforsError, isStralforsError } from '../../src/index.js';
import { KINDS, KIND_LIST } from '../helpers/kinds.ts';

const SAFE_KEYS = new Set([
  'name', 'kind', 'message', 'operation', 'status', 'traceId', 'retryable', 'outcome', 'attachments',
  'field', 'fields', 'violations', 'retryAfterMs', 'paths',
]);

describe('StralforsError', () => {
  it('FR-024: ERROR_KINDS lists exactly the documented kinds', () => {
    expect([...ERROR_KINDS].toSorted()).toEqual(KIND_LIST.toSorted());
  });

  it.each(KIND_LIST)('FR-024: kind %s constructs as an Error with that kind', (kind) => {
    const e = new StralforsError(kind, { operation: 'omni.apiInfo' });
    expect(e).toBeInstanceOf(Error);
    expect(e.kind).toBe(kind);
    expect(e.operation).toBe('omni.apiInfo');
  });

  it.each(KIND_LIST)('FR-025: kind %s has a fixed, non-empty message independent of details', (kind) => {
    const a = new StralforsError(kind, { operation: 'omni.apiInfo', status: 400, traceId: 'trace-a', rawBody: 'body a' });
    const b = new StralforsError(kind, { operation: 'tracking.search', status: 500, traceId: 'trace-b', rawBody: 'body b' });
    expect(a.message.length).toBeGreaterThan(0);
    expect(a.message).toBe(b.message);
  });

  it.each(KIND_LIST)('FR-025: kind %s has the documented retryable flag', (kind) => {
    expect(new StralforsError(kind, { operation: 'omni.apiInfo' }).retryable).toBe(KINDS[kind]);
  });

  it('FR-025: status, traceId and operation are kept', () => {
    const e = new StralforsError('upstream', { operation: 'omni.apiInfo', status: 502, traceId: '00-trace-01' });
    expect({ status: e.status, traceId: e.traceId, operation: e.operation }).toEqual({
      status: 502,
      traceId: '00-trace-01',
      operation: 'omni.apiInfo',
    });
  });

  it('FR-025: raw vendor payload fields are readable by name but non-enumerable', () => {
    const e = new StralforsError('validation_failed', {
      operation: 'omni.invoices.validate',
      violations: [],
      faults: [{ faultCode: '' }],
      errors: { x: ['y'] },
      detail: 'detail text',
      actionId: 'action-id',
      rawBody: 'raw body',
    });
    for (const k of ['faults', 'errors', 'detail', 'actionId', 'rawBody']) {
      expect(e).toHaveProperty(k);
      expect(Object.keys(e)).not.toContain(k);
    }
  });

  it('FR-025: toJSON emits only safe fields', () => {
    const e = new StralforsError('bad_request', {
      operation: 'omni.invoices.validate',
      status: 400,
      traceId: '00-trace-01',
      fields: ['documentHeader.timeStamp'],
      errors: { 'documentHeader.timeStamp': ['bad'] },
      detail: 'detail text',
      rawBody: 'raw body',
    });
    const out = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
    expect(Object.keys(out).filter((k) => !SAFE_KEYS.has(k))).toEqual([]);
    expect(out).toMatchObject({ kind: 'bad_request', status: 400, traceId: '00-trace-01', retryable: false, fields: ['documentHeader.timeStamp'] });
  });

  it('FR-025: util.inspect omits raw vendor payload fields', () => {
    const e = new StralforsError('auth', { operation: 'token', status: 401, detail: 'detail-sentinel', rawBody: 'body-sentinel' });
    const out = inspect(e, { showHidden: false, depth: 10 });
    expect(out).toContain('auth');
    expect(out).not.toContain('detail-sentinel');
    expect(out).not.toContain('body-sentinel');
  });

  it('FR-032: isStralforsError recognises an error from another module instance', async () => {
    vi.resetModules();
    const other = (await import('../../src/index.js')) as typeof import('../../src/index.js');
    expect(other.StralforsError).not.toBe(StralforsError);
    const foreign = new other.StralforsError('timeout', { operation: 'omni.apiInfo' });
    expect(foreign).not.toBeInstanceOf(StralforsError);
    expect(isStralforsError(foreign)).toBe(true);
  });

  it('FR-032: isStralforsError rejects plain errors and look-alike objects', () => {
    expect(isStralforsError(new Error('x'))).toBe(false);
    expect(isStralforsError({ kind: 'timeout', message: 'x', retryable: true })).toBe(false);
    expect(isStralforsError(null)).toBe(false);
  });

  it('FR-024: name is StralforsError', () => {
    expect(new StralforsError('timeout', { operation: 'omni.apiInfo' }).name).toBe('StralforsError');
  });

  it('FR-025: an undefined safe field is absent from Object.keys and JSON', () => {
    const e = new StralforsError('upstream', { operation: 'omni.apiInfo', status: undefined, traceId: undefined });
    expect(Object.keys(e)).not.toContain('status');
    expect(Object.keys(e)).not.toContain('traceId');
    const out = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
    expect('status' in out || 'traceId' in out).toBe(false);
  });
});
