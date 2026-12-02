// Local Channel Lookup request checks (FR-018). Errors name top-level fields only, never values.
import { LOOKUP_CHANNELS } from '../constants.js';
import { StralforsError } from '../errors/error.js';
import { isList, rec } from '../errors/map.js';
import { UUID } from '../omni/checks.js';

const RECIPIENTS = new Set(['kivraRecipient', 'billoRecipient', 'einvoiceB2CRecipient', 'einvoiceB2BRecipient']);

const fail = (operation: string, fields: string[]): void => {
  if (fields.length > 0) throw new StralforsError('request_invalid', { operation, fields });
};
const sized = (v: unknown, max: number): v is readonly unknown[] => isList(v) && v.length >= 1 && v.length <= max;
const text = (v: unknown, max: number) => typeof v === 'string' && v.length >= 1 && v.length <= max;

export function checkLookup(req: unknown, operation: string): void {
  const r = rec(req);
  const bad: string[] = [];
  const channels = r?.['channels'];
  if (!sized(channels, LOOKUP_CHANNELS.length) || !channels.every((c) => (LOOKUP_CHANNELS as readonly unknown[]).includes(c))) bad.push('channels');
  const candidates = r?.['candidates'];
  if (!sized(candidates, 1000) || !candidates.every((c) => text(c, 40))) bad.push('candidates');
  fail(operation, bad);
}

/** True for a candidate with a unique 1-100 character reference id and only known recipient objects, at least one. */
function candidateOk(v: unknown, seen: Set<unknown>): boolean {
  const c = rec(v);
  if (!c || !text(c['referenceId'], 100) || seen.has(c['referenceId'])) return false;
  seen.add(c['referenceId']);
  const keys = Object.keys(c).filter((k) => k !== 'referenceId' && c[k] !== undefined);
  return keys.length > 0 && keys.every((k) => RECIPIENTS.has(k) && rec(c[k]) !== undefined);
}

export function checkExtendedLookup(req: unknown, operation: string): void {
  const candidates = rec(req)?.['candidates'];
  const seen = new Set<unknown>();
  if (!sized(candidates, 1000) || !candidates.every((c) => candidateOk(c, seen))) fail(operation, ['candidates']);
}

/** D-LOOKUP-ID-FORMAT: a result id is a UUID in any letter case; anything else never reaches a URL. */
export function checkCorrelationId(id: unknown, operation: string): asserts id is string {
  if (typeof id !== 'string' || !UUID.test(id)) throw new StralforsError('request_invalid', { operation, fields: ['correlationId'] });
}
