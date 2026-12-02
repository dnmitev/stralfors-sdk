// Automatic request checks before validate and send (FR-008). Names failing fields, never values.
import { StralforsError } from '../errors/error.js';
import { rec } from '../errors/map.js';
import type { DocumentType } from '../types/omni.js';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// D-OMNI-TIMESTAMP: literal `Z`, no milliseconds, no offset.
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Body fields typed `IsoDate` in src/types/omni.ts; keys are unique to date fields in the v2 body. */
const DATE_KEYS = new Set([
  'issueDate', 'taxPointDate', 'paymentDueDate', 'startDate', 'endDate', 'actualDeliveryDate',
  'previousMeterReadingDate', 'latestMeterReadingDate', 'date',
]);

const matches = (re: RegExp, v: unknown) => typeof v === 'string' && re.test(v);

/** Collects the paths of malformed date fields under `v`; a cycle is not followed (the transport refuses it). */
function dates(v: unknown, path: string, bad: string[], ancestors = new WeakSet<object>()): void {
  if (typeof v !== 'object' || v === null || ancestors.has(v)) return;
  ancestors.add(v);
  for (const [k, x] of Object.entries(v)) {
    const p = `${path}.${k}`;
    if (!DATE_KEYS.has(k)) dates(x, p, bad, ancestors);
    else if (x !== undefined && !matches(DATE, x)) bad.push(p);
  }
  ancestors.delete(v);
}

/** Throws `request_invalid` naming every failing field of a validate or send request. */
export function checkSendRequest(type: DocumentType, req: unknown, operation: string): void {
  const r = rec(req);
  const doc = rec(r?.['document']);
  const header = rec(doc?.['documentHeader']);
  const part = type === 'invoices' ? 'invoice' : 'letter';
  const body = rec(doc?.[part]);
  const bad: string[] = [];
  if (!matches(UUID, r?.['actionId'])) bad.push('actionId');
  const cons = r?.['consignmentId'];
  if (typeof cons !== 'string' || cons.length < 10 || cons.length > 50) bad.push('consignmentId');
  if (!header) bad.push('document.documentHeader');
  else if (header['timeStamp'] !== undefined && !matches(TIMESTAMP, header['timeStamp'])) bad.push('document.documentHeader.timeStamp');
  if (!body) bad.push(`document.${part}`);
  dates(body, `document.${part}`, bad);
  if (bad.length > 0) throw new StralforsError('request_invalid', { operation, fields: bad });
}
