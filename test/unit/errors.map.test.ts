import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapHttpError } from '../../src/errors/map.ts';
import { narrow } from '../helpers/kinds.ts';

const ctx = { operation: 'omni.invoices.validate' };
const JSON_CT = { 'content-type': 'application/json; charset=utf-8' };
const res = (status: number, body: unknown, headers: Record<string, string> = JSON_CT) => ({
  status,
  headers,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const ENGINE = 'Unexpected error occurred while evaluating rule';

const compositeFault = (paramValues: { param: string; value: string }[]) =>
  res(400, { compositeFault: { faults: [{ faultCode: '', faultMessage: '', paramValues }] } });

describe('mapHttpError', () => {
  afterEach(() => vi.useRealTimers());

  it('Story 2 #5 D-OMNI-FAULT-PARAMS: composite fault with empty fault codes -> validation_failed with violations from param/value pairs', () => {
    const e = mapHttpError(
      compositeFault([
        { param: '#1042:Kivra:documentHeader.channelMetadata.kivra.subject', value: 'Required | Max length 140' },
        { param: '#2001:documentHeader.timeStamp', value: 'Pattern ^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$' },
      ]),
      ctx,
    );
    expect(narrow(e, 'validation_failed').violations).toEqual([
      { ruleId: '1042', tag: 'Kivra', path: 'documentHeader.channelMetadata.kivra.subject', criteria: ['Required', 'Max length 140'] },
      { ruleId: '2001', path: 'documentHeader.timeStamp', criteria: ['Pattern ^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$'] },
    ]);
  });

  it('Story 2 #6 D-OMNI-FAULT-PARAMS D-OMNI-ENGINE-EXCEPTION: engine-exception text is removed from criteria and flagged serverFault', () => {
    const e = mapHttpError(compositeFault([{ param: '#77:documentHeader.sTT.externalDocId', value: `Required | ${ENGINE} ${randomUUID()}` }]), ctx);
    expect(narrow(e, 'validation_failed').violations).toEqual([{ ruleId: '77', path: 'documentHeader.sTT.externalDocId', criteria: ['Required'], serverFault: true }]);
  });

  it('D-OMNI-FAULT-PARAMS: raw faults stay readable but non-enumerable', () => {
    const e = mapHttpError(compositeFault([{ param: '#1:documentHeader', value: 'Required' }]), ctx);
    expect(Array.isArray(narrow(e, 'validation_failed').faults)).toBe(true);
    expect(Object.keys(e)).not.toContain('faults');
  });

  it('Story 2 #7 D-OMNI-PROBLEM-DETAILS: problem details -> bad_request with fields, $. stripped, dto dropped, traceId kept', () => {
    const e = mapHttpError(
      res(400, {
        type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
        title: 'One or more validation errors occurred.',
        status: 400,
        traceId: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
        errors: { '$.documentHeader.timeStamp': ['could not be converted'], dto: ['The dto field is required.'] },
      }, { 'content-type': 'application/problem+json; charset=utf-8' }),
      ctx,
    );
    expect(narrow(e, 'bad_request').fields).toEqual(['documentHeader.timeStamp']);
    expect(e.traceId).toBe('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01');
  });

  it('D-OMNI-PROBLEM-DETAILS: dto is kept when it is the only field named', () => {
    const e = mapHttpError(res(400, { title: 'x', status: 400, errors: { dto: ['The dto field is required.'] } }), ctx);
    expect(narrow(e, 'bad_request').fields).toEqual(['dto']);
  });

  it('D-OMNI-PROBLEM-DETAILS: raw errors map is non-enumerable', () => {
    const e = mapHttpError(res(400, { title: 'x', status: 400, errors: { '$.a': ['b'] } }), ctx);
    expect(narrow(e, 'bad_request').errors).toEqual({ '$.a': ['b'] });
    expect(Object.keys(e)).not.toContain('errors');
  });

  it('FR-025: 404 JSON -> agreement_not_found carrying actionId non-enumerable', () => {
    const actionId = randomUUID();
    const e = mapHttpError(res(404, { message: 'not found' }), { ...ctx, actionId });
    expect(narrow(e, 'agreement_not_found').actionId).toBe(actionId);
    expect(Object.keys(e)).not.toContain('actionId');
  });

  it('D-ROUTE-404: 404 with a plain-text gateway body -> route_not_found', () => {
    const e = mapHttpError(res(404, 'no mapping rule matched', { 'content-type': 'text/plain' }), ctx);
    expect(e.kind).toBe('route_not_found');
  });

  it('FR-025: mapped errors carry status and operation', () => {
    const e = mapHttpError(res(409, { message: 'duplicate' }), ctx);
    expect({ kind: e.kind, status: e.status, operation: e.operation }).toEqual({ kind: 'conflict', status: 409, operation: ctx.operation });
  });

  it.each([
    [401, 'auth', false],
    [403, 'forbidden', false],
    [409, 'conflict', false],
    [408, 'upstream', true],
    [500, 'upstream', true],
    [502, 'upstream', true],
    [503, 'upstream', true],
    [418, 'bad_request', false],
  ] as const)('FR-024, phase-11 R2: status %i -> %s (retryable %s)', (status, kind, retryable) => {
    const e = mapHttpError(res(status, { message: 'x' }), ctx);
    expect({ kind: e.kind, retryable: e.retryable }).toEqual({ kind, retryable });
  });

  it('FR-025: 429 with Retry-After seconds -> rate_limited with retryAfterMs', () => {
    const e = mapHttpError(res(429, {}, { ...JSON_CT, 'retry-after': '7' }), ctx);
    expect(narrow(e, 'rate_limited').retryAfterMs).toBe(7000);
  });

  it('FR-025: 429 with Retry-After HTTP date -> retryAfterMs until that date', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    const e = mapHttpError(res(429, {}, { ...JSON_CT, 'retry-after': new Date('2030-01-01T00:00:05Z').toUTCString() }), ctx);
    expect(narrow(e, 'rate_limited').retryAfterMs).toBe(5000);
  });

  it('FR-025: 429 without Retry-After -> retryAfterMs undefined', () => {
    const e = mapHttpError(res(429, {}), ctx);
    expect(narrow(e, 'rate_limited').retryAfterMs).toBeUndefined();
  });

  it('FR-024: 400 with a JSON array body -> bad_request without fields', () => {
    const e = mapHttpError(res(400, [{ param: '#1:a', value: 'Required' }]), ctx);
    expect(narrow(e, 'bad_request').fields).toEqual([]);
  });

  it('D-OMNI-FAULT-PARAMS: faults that is not an array -> bad_request', () => {
    const e = mapHttpError(res(400, { compositeFault: { faults: 'x' } }), ctx);
    expect(e.kind).toBe('bad_request');
  });

  it('D-OMNI-FAULT-PARAMS: non-object faults and paramValues entries are tolerated', () => {
    const e = mapHttpError(res(400, { compositeFault: { faults: [null, 1, 'x', { paramValues: 'x' }, { paramValues: [null, 5, {}] }] } }), ctx);
    expect(narrow(e, 'validation_failed').violations).toEqual([
      { path: '', criteria: [] },
      { path: '', criteria: [] },
      { path: '', criteria: [] },
    ]);
  });

  it('D-OMNI-FAULT-PARAMS: missing value -> no criteria; missing param -> empty path', () => {
    const e = mapHttpError(res(400, { compositeFault: { faults: [{ paramValues: [{ param: '#5:a.b' }, { value: 'Required' }] }] } }), ctx);
    expect(narrow(e, 'validation_failed').violations).toEqual([
      { ruleId: '5', path: 'a.b', criteria: [] },
      { path: '', criteria: ['Required'] },
    ]);
  });

  it.each(['x#5:a.b', '#5', '5:a.b', '#a:b'])('D-OMNI-FAULT-PARAMS: param %s not in #id[:tag]:path form -> whole param is the path', (param) => {
    const e = mapHttpError(compositeFault([{ param, value: 'Required' }]), ctx);
    expect(narrow(e, 'validation_failed').violations).toEqual([{ path: param, criteria: ['Required'] }]);
  });

  it('D-OMNI-PROBLEM-DETAILS: $. is stripped only as a prefix', () => {
    const e = mapHttpError(res(400, { title: 'x', status: 400, errors: { 'a.$.b': ['x'], $xa: ['x'], '$.c': ['x'] } }), ctx);
    expect(narrow(e, 'bad_request').fields).toEqual(['a.$.b', '$xa', 'c']);
  });

  it.each(['1.5', '2x'])('FR-025: 429 with Retry-After %s -> retryAfterMs undefined', (value) => {
    const e = mapHttpError(res(429, {}, { ...JSON_CT, 'retry-after': value }), ctx);
    expect(narrow(e, 'rate_limited').retryAfterMs).toBeUndefined();
  });
});

// T125, FR-025: statuses the contract does not list are client errors the caller can only fix by
// changing the request, so they map to `bad_request` (non-retryable), never `upstream`.
// Choice of kind: `bad_request` is the existing non-retryable kind for a request the server refused;
// contracts/errors.md should say "other 4xx" there and drop "other statuses" from `upstream`.
describe('unlisted 4xx statuses (T125, FR-025)', () => {
  it.each([405, 413, 415, 422])('T125, FR-025: status %i -> bad_request, not retryable', (status) => {
    const e = mapHttpError(res(status, { title: 'x' }), ctx);
    expect(e.kind).toBe('bad_request');
    expect(e.retryable).toBe(false);
    expect(e.status).toBe(status);
  });

  it('T125, FR-025: every 4xx outside the listed ones and 408 -> a non-retryable kind other than upstream', () => {
    const listed = new Set([400, 401, 403, 404, 408, 409, 429]);
    for (let status = 400; status <= 499; status++) {
      if (listed.has(status)) continue;
      const e = mapHttpError(res(status, 'not json'), ctx);
      expect({ status, kind: e.kind, retryable: e.retryable }).toEqual({ status, kind: 'bad_request', retryable: false });
    }
  });

  it.each([405, 422])('T125, FR-025, phase-11 R2: status %i with no errors in the body -> bad_request with fields []', (status) => {
    expect(narrow(mapHttpError(res(status, {}), ctx), 'bad_request').fields).toEqual([]);
  });

  it('FR-025: 408 stays upstream and retryable', () => {
    const e = mapHttpError(res(408, {}), ctx);
    expect({ kind: e.kind, retryable: e.retryable }).toEqual({ kind: 'upstream', retryable: true });
  });
});
