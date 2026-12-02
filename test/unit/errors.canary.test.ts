// Identity canaries (SC-004, constitution III): planted identity values reach the error only through
// raw vendor payloads and must never surface in message, spread, Object.assign, JSON or inspect output.
import { randomInt, randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import { mapHttpError } from '../../src/errors/map.ts';
import { StralforsError } from '../../src/index.js';
import { KIND_LIST } from '../helpers/kinds.ts';

const planted = {
  clientId: `client-${randomUUID().slice(0, 8)}`,
  agreementId: randomUUID(),
  correlationId: randomUUID(),
  guid: randomUUID().toUpperCase(),
  candidate: `19${String(randomInt(1e9)).padStart(10, '0')}`,
};
const values = Object.values(planted);
const vendorText = `client ${planted.clientId} agreement '${planted.agreementId}' correlation ${planted.correlationId} request ${planted.guid} candidate ${planted.candidate}`;

const outputs = (e: Error): Record<string, string> => ({
  message: e.message,
  spread: JSON.stringify({ ...e }) + inspect({ ...e }),
  assign: JSON.stringify(Object.assign({}, e)) + inspect(Object.assign({}, e)),
  json: JSON.stringify(e),
  inspect: inspect(e, { depth: 10 }),
});

/** `via: value` for every planted value found in any output channel. */
const leaks = (e: Error) =>
  Object.entries(outputs(e)).flatMap(([via, text]) => values.filter((v) => text.includes(v)).map((v) => `${via}: ${v}`));

describe('identity canaries', () => {
  it.each(KIND_LIST)('SC-004: kind %s built from raw vendor payload leaks no planted id', (kind) => {
    const e = new StralforsError(kind, {
      operation: 'omni.invoices.validate',
      status: 400,
      faults: [{ faultCode: '', paramValues: [{ param: vendorText, value: vendorText }] }],
      errors: { [vendorText]: [vendorText] },
      detail: vendorText,
      actionId: planted.agreementId,
      rawBody: vendorText,
    });
    expect(leaks(e)).toEqual([]);
  });

  const json = { 'content-type': 'application/json' };
  const cases: [string, { status: number; headers: Record<string, string>; body: string }][] = [
    ['400 composite fault', {
      status: 400,
      headers: json,
      body: JSON.stringify({
        compositeFault: { faults: [{ faultCode: '', paramValues: [{ param: '#101:documentHeader.timeStamp', value: `Required | Unexpected error occurred: ${vendorText}` }] }] },
      }),
    }],
    ['400 problem details', {
      status: 400,
      headers: { 'content-type': 'application/problem+json' },
      body: JSON.stringify({ title: vendorText, detail: vendorText, status: 400, traceId: '00-trace-01', errors: { '$.documentHeader.timeStamp': [vendorText] } }),
    }],
    ['401', { status: 401, headers: json, body: JSON.stringify({ message: vendorText }) }],
    ['403', { status: 403, headers: json, body: JSON.stringify({ message: vendorText }) }],
    ['404 JSON', { status: 404, headers: json, body: JSON.stringify({ message: vendorText }) }],
    ['404 text', { status: 404, headers: { 'content-type': 'text/plain' }, body: vendorText }],
    ['409', { status: 409, headers: json, body: JSON.stringify({ message: vendorText }) }],
    ['429', { status: 429, headers: { ...json, 'retry-after': '2' }, body: JSON.stringify({ message: vendorText }) }],
    ['500', { status: 500, headers: json, body: JSON.stringify({ message: vendorText }) }],
  ];

  it.each(cases)('SC-004: mapped %s response leaks no planted id', (_name, res) => {
    expect(leaks(mapHttpError(res, { operation: 'omni.invoices.validate', actionId: planted.agreementId }))).toEqual([]);
  });
});
