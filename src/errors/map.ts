// HTTP error response -> StralforsError (contracts/errors.md). Never throws on any input.
import { StralforsError, type Violation } from './error.js';

export interface HttpErrorResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `v` if it is a plain JSON object. */
export const rec = (v: unknown): Rec | undefined => (isRec(v) ? v : undefined);
/** True if `v` is an array (typed without `any`). */
export const isList = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

// D-OMNI-FAULT-PARAMS: `param` is `#<ruleId>[:<tag>]:<path>`, `value` is criteria joined by ` | `,
// and a rule the engine failed on carries this exception text.
const PARAM = /^#(\d+)(?::([^:]+))?:(.+)$/;
const ENGINE = 'Unexpected error occurred';

function violation(pv: unknown): Violation {
  const param = str(rec(pv)?.['param']) ?? '';
  const m = PARAM.exec(param);
  const v: Violation = { ruleId: m?.[1], tag: m?.[2], path: m?.[3] ?? param, criteria: [] };
  for (const part of (str(rec(pv)?.['value']) ?? '').split(' | ')) {
    const at = part.indexOf(ENGINE);
    if (at >= 0) v.serverFault = true;
    const c = (at >= 0 ? part.slice(0, at) : part).trim();
    if (c) v.criteria.push(c);
  }
  return v;
}

// D-OMNI-PROBLEM-DETAILS: binding errors name JSON paths with a `$.` prefix, plus a generic `dto`
// entry that only matters when nothing else is named.
function fieldNames(errors: Rec | undefined): string[] {
  const names = Object.keys(errors ?? {}).map((k) => k.replace(/^\$\./, ''));
  const named = names.filter((n) => n !== 'dto');
  return named.length > 0 ? named : names;
}

/** Retry-After as seconds or an HTTP date; a missing header reads as 'undefined', which parses to NaN. */
function retryAfterMs(value: string): number | undefined {
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isNaN(ms) ? undefined : Math.max(0, ms);
}

/** Maps a non-2xx response; vendor text is kept only in non-enumerable fields. */
export function mapHttpError(res: HttpErrorResponse, ctx: { operation: string; actionId?: string }): StralforsError {
  let json: unknown;
  try {
    json = JSON.parse(res.body);
  } catch {
    // not JSON, whatever the content type says
  }
  const j = rec(json);
  const base = { operation: ctx.operation, status: res.status, traceId: str(j?.['traceId']), rawBody: res.body };
  switch (res.status) {
    case 400: {
      const faults = rec(j?.['compositeFault'])?.['faults'];
      if (isList(faults)) {
        const pvs = faults.flatMap((f: unknown) => {
          const pv = rec(f)?.['paramValues'];
          return isList(pv) ? pv : [];
        });
        return new StralforsError('validation_failed', { ...base, faults, violations: pvs.map(violation) });
      }
      const errors = rec(j?.['errors']);
      return new StralforsError('bad_request', {
        ...base,
        fields: fieldNames(errors),
        ...(errors ? { errors } : {}),
      });
    }
    case 401:
      return new StralforsError('auth', base);
    case 403:
      return new StralforsError('forbidden', base);
    case 404:
      // D-ROUTE-404: the gateway answers unrouted paths with a non-JSON body
      if (json === undefined) return new StralforsError('route_not_found', base);
      return new StralforsError('agreement_not_found', { ...base, actionId: ctx.actionId });
    case 409:
      return new StralforsError('conflict', base);
    case 429: {
      return new StralforsError('rate_limited', { ...base, retryAfterMs: retryAfterMs(String([res.headers['retry-after']].flat()[0])) });
    }
    default:
      return new StralforsError('upstream', base);
  }
}
