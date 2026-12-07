// HTTP error response -> StralforsError (contracts/errors.md). Never throws on any input.
import type { RawResponse } from '../transport/agent.js';
import { StralforsError, type Violation } from './error.js';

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
// D-OMNI-ENGINE-EXCEPTION: that text marks a rule the engine itself failed on (`serverFault`), not
// a fault in the caller's document.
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

// IMF-fixdate, e.g. `Sun, 06 Nov 1994 08:49:37 GMT`.
// ponytail: the obsolete RFC 850 and asctime date forms read as no hint; add them if a server sends them.
const HTTP_DATE = /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/;

/** Retry-After as delta-seconds or an IMF-fixdate; anything else (including a missing header) is undefined. */
function retryAfterMs(value: string): number | undefined {
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : HTTP_DATE.test(value) ? Date.parse(value) - Date.now() : NaN;
  return Number.isNaN(ms) ? undefined : Math.max(0, ms);
}

function badRequest(base: ConstructorParameters<typeof StralforsError>[1], j: Rec | undefined): StralforsError {
  const errors = rec(j?.['errors']);
  // Catalog keys can echo request values (organisation number, address), so `fields` stays empty there.
  const fields = base.operation.startsWith('catalog.') ? [] : fieldNames(errors);
  return new StralforsError('bad_request', { ...base, fields, ...(errors ? { errors } : {}) });
}

/** Maps a non-2xx response; vendor text is kept only in non-enumerable fields. */
export function mapHttpError(res: RawResponse, ctx: { operation: string; actionId?: string }): StralforsError {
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
      // ponytail: scoped by operation prefix (here and in `badRequest`, which also blanks `fields` for catalog); the audit may generalise this to "faults without paramValues" for every operation (research R4b)
      if (isList(faults) && ctx.operation.startsWith('catalog.')) {
        const icd = faults.some((f) => /ICD code not valid/i.test(str(rec(f)?.['faultMessage']) ?? '')) || /ICD code not valid/i.test(str(j?.['message']) ?? '');
        return new StralforsError('bad_request', { ...base, fields: icd ? ['code'] : [] });
      }
      if (isList(faults)) {
        const pvs = faults.flatMap((f: unknown) => {
          const pv = rec(f)?.['paramValues'];
          return isList(pv) ? pv : [];
        });
        return new StralforsError('validation_failed', { ...base, faults, violations: pvs.map(violation) });
      }
      return badRequest(base, j);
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
      // D-OMNI-DUPLICATE-WINDOW: the (consignment id, agreement id) pair was used within the window;
      // its message embeds both ids, so it stays in the non-enumerable raw body only
      return new StralforsError('conflict', base);
    case 429: {
      return new StralforsError('rate_limited', { ...base, retryAfterMs: retryAfterMs(String([res.headers['retry-after']].flat()[0])) });
    }
    default:
      // FR-025: any other 4xx (405, 413, 415, 422, ...) is a refusal of the request as sent, so it is
      // not retryable; 408, 5xx and other statuses stay `upstream`.
      if (res.status >= 400 && res.status < 500 && res.status !== 408) return badRequest(base, j);
      return new StralforsError('upstream', base);
  }
}
