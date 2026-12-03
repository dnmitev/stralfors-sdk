// Track & Trace raw operations (FR-021, FR-023, FR-034). Answers are returned as received; the
// outcome helpers in src/helpers/tracking-map.ts never run here.
import type { CallOptions } from '../config.js';
import { ENDPOINTS } from '../constants.js';
import { StralforsError } from '../errors/error.js';
import { rec } from '../errors/map.js';
import { withQuery } from '../omni/documents.js';
import { historySchema, trackPageSchema } from '../schemas/tracking.js';
import type { Transport } from '../transport/request.js';
import type { DocumentHistory, TrackPage, TrackQuery } from '../types/tracking.js';

/** Track & Trace operations; answers can contain recipient data (FR-023). */
export interface TrackingApi {
  /** searches by exactly one key; checked locally first (FR-021) */
  search(query: TrackQuery, opts?: CallOptions): Promise<TrackPage>;
  /** the history of one document */
  history(documentId: string, opts?: CallOptions): Promise<DocumentHistory>;
}

const KEYS = ['invoiceNumber', 'extDocumentId', 'documentId'] as const;
// Blank values are refused; non-blank values are sent exactly as given, never trimmed.
const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/**
 * The query parameters of a valid search; `request_invalid` naming fields only otherwise (Story 6 #1).
 * D-TT-IDS-NOT-FROM-SEND: one key may match several documents; all are returned.
 */
function checkQuery(query: unknown, operation: string): Record<string, string | number | undefined> {
  const q = rec(query) ?? {};
  const keys = KEYS.filter((k) => q[k] !== undefined);
  const bad: string[] = keys.length === 1 ? keys.filter((k) => !text(q[k])) : [...KEYS];
  if (q['lastDocumentId'] !== undefined && !text(q['lastDocumentId'])) bad.push('lastDocumentId');
  if (q['channelId'] !== undefined && !Number.isSafeInteger(q['channelId'])) bad.push('channelId');
  if (bad.length > 0) throw new StralforsError('request_invalid', { operation, fields: bad });
  const params: Record<string, string | number | undefined> = {};
  for (const k of [...keys, 'lastDocumentId', 'channelId']) params[k] = q[k] as string | number | undefined;
  return params;
}

export function trackingApi(request: Transport['request']): TrackingApi {
  const paths = ENDPOINTS.tracking;
  return {
    async search(query, opts) {
      const operation = 'tracking.search';
      const path = withQuery(paths.search, checkQuery(query, operation));
      return request({ operation, method: 'GET', path, schema: trackPageSchema }, opts);
    },
    async history(documentId, opts) {
      const operation = 'tracking.history';
      if (!text(documentId)) throw new StralforsError('request_invalid', { operation, fields: ['documentId'] });
      // the id lands in the path: encoded so it cannot change the route
      const path = paths.history.replace('{documentId}', encodeURIComponent(documentId));
      return request({ operation, method: 'GET', path, schema: historySchema }, opts);
    },
  };
}
