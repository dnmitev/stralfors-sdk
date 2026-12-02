// Channel Lookup operations (FR-017, FR-020). Candidates travel in request bodies only.
import type { CallOptions } from '../config.js';
import { ENDPOINTS } from '../constants.js';
import { isStralforsError } from '../errors/error.js';
import { rec } from '../errors/map.js';
import { extendedDoneSchema, lookupDoneSchema, startedSchema } from '../schemas/lookup.js';
import type { RawResponse } from '../transport/agent.js';
import type { Transport } from '../transport/request.js';
import type { ExtendedLookupRead, ExtendedLookupRequest, LookupRead, LookupRequest, LookupStarted } from '../types/lookup.js';
import { checkCorrelationId, checkExtendedLookup, checkLookup } from './checks.js';

/** Channel Lookup operations. */
export interface LookupApi {
  /** starts a plain lookup; checked locally first (FR-018) */
  start(req: LookupRequest, opts?: CallOptions): Promise<LookupStarted>;
  /** reads a plain lookup; `pending` until done (D-LOOKUP-PENDING-404) */
  read(correlationId: string, opts?: CallOptions): Promise<LookupRead>;
  /** starts an extended lookup; checked locally first (FR-018, D-LOOKUP-EXTENDED-PROD-ONLY) */
  startExtended(req: ExtendedLookupRequest, opts?: CallOptions): Promise<LookupStarted>;
  /** reads an extended lookup; `pending` until done (D-LOOKUP-EXTENDED-PENDING-400) */
  readExtended(correlationId: string, opts?: CallOptions): Promise<ExtendedLookupRead>;
}

// a fresh object per read: callers may mutate what they get
const pending = (): { state: 'pending' } => ({ state: 'pending' });
const TOP_LEVEL = new Set(['channels', 'candidates', 'subCustomers']);

const json = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

// D-LOOKUP-PENDING-404: a JSON 404 is pending; a non-JSON 404 is an unrouted path (D-ROUTE-404).
const pending404 = (res: RawResponse) => (res.status === 404 && json(res.body) !== undefined ? pending() : undefined);

// D-LOOKUP-EXTENDED-PENDING-400: the body is "invalid lookup" as text, a JSON string or a JSON `message`.
const pending400 = (res: RawResponse) => {
  if (res.status !== 400) return undefined;
  const j = json(res.body) ?? res.body;
  const message = typeof j === 'string' ? j : rec(j)?.['message'];
  return typeof message === 'string' && /^invalid lookup\.?$/i.test(message.trim()) ? pending() : undefined;
};

/** A start's binding errors may echo candidate values as field names; keep the known top-level names only (FR-020). */
const topLevelFields = (e: unknown): never => {
  if (isStralforsError(e) && e.kind === 'bad_request') {
    const fields = e.fields.map((f) => /^[A-Za-z]+/.exec(f)?.[0] ?? '').filter((f) => TOP_LEVEL.has(f));
    Object.assign(e, { fields: [...new Set(fields)] });
  }
  throw e;
};

export function lookupApi(request: Transport['request']): LookupApi {
  const paths = ENDPOINTS.lookup;
  const read = (id: string) => paths.read.replace('{correlationId}', id);
  const readExtended = (id: string) => paths.readExtended.replace('{correlationId}', id);
  return {
    async start(req, opts) {
      const operation = 'lookup.start';
      checkLookup(req, operation);
      return request({ operation, method: 'POST', path: paths.start, body: req, schema: startedSchema }, opts).catch(topLevelFields);
    },
    async read(correlationId, opts) {
      const operation = 'lookup.read';
      checkCorrelationId(correlationId, operation);
      return request<LookupRead>({ operation, method: 'GET', path: read(correlationId), schema: lookupDoneSchema, fallback: pending404 }, opts);
    },
    async startExtended(req, opts) {
      const operation = 'lookup.startExtended';
      checkExtendedLookup(req, operation);
      return request({ operation, method: 'POST', path: paths.startExtended, body: req, schema: startedSchema }, opts).catch(topLevelFields);
    },
    async readExtended(correlationId, opts) {
      const operation = 'lookup.readExtended';
      checkCorrelationId(correlationId, operation);
      return request<ExtendedLookupRead>({ operation, method: 'GET', path: readExtended(correlationId), schema: extendedDoneSchema, fallback: pending400 }, opts);
    },
  };
}
