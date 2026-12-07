// The client: credentials, connection pool and the operation groups (FR-001, FR-003, FR-004, FR-005).
import { resolveOptions, type CallOptions, type ClientOptions } from './config.js';
import { catalogApi, type CatalogApi } from './catalog/api.js';
import { ENDPOINTS } from './constants.js';
import type { Credentials } from './credentials.js';
import { StralforsError } from './errors/error.js';
import { lookupApi, type LookupApi } from './lookup/api.js';
import { omniDocuments, type OmniDocumentApi } from './omni/documents.js';
import { apiInfoSchema, invoiceExampleSchema, letterExampleSchema, templatesSchema } from './schemas/omni.js';
import { trackingApi, type TrackingApi } from './tracking/api.js';
import { createTransport, type Transport, type TransportRequest } from './transport/request.js';
import type { ApiInfo, InvoiceDocument, InvoiceTemplate, LetterDocument, LetterLayout } from './types/omni.js';

/** An SDK client; one connection pool and one token cache per client. */
export interface StralforsClient {
  /** environment chosen at creation */
  readonly environment: 'test' | 'prod';
  /** scopes of the current token; fetches a token when none is cached (FR-003) */
  scopes(opts?: CallOptions): Promise<string[]>;
  /** replaces the credentials; in-flight calls finish on the old ones (FR-004). Throws `config`. */
  setCredentials(credentials: Credentials): void;
  /** closes the connection pool; later calls reject with `config` */
  close(): Promise<void>;
  /** Omni API: invoices and letters */
  omni: {
    /** API info, the health and lifecycle signal (research R15) */
    apiInfo(opts?: CallOptions): Promise<ApiInfo>;
    /** invoice operations */
    invoices: OmniDocumentApi<InvoiceDocument, InvoiceTemplate>;
    /** letter operations; `templates` reads layouts */
    letters: OmniDocumentApi<LetterDocument, LetterLayout, 'layoutStandardId'>;
  };
  /** EDI Catalog: route selection by organisation number (FR-044) */
  catalog: CatalogApi;
  /** Channel Lookup: start, then read until done (FR-017) */
  lookup: LookupApi;
  /** Track & Trace: search and history, returned as received (FR-021, FR-023) */
  tracking: TrackingApi;
}

/** Creates a client; throws `config` on invalid options or credentials. */
export function createClient(options: ClientOptions): StralforsClient {
  if (typeof options !== 'object' || options === null) throw new StralforsError('config', { operation: 'createClient' });
  const resolved = resolveOptions(options);
  const open = (credentials: Credentials, operation?: string) => ({ transport: createTransport({ ...resolved, credentials }, operation), calls: 0 });
  // One pool per credential set. A replaced pool closes once its last in-flight call settles.
  let current = open(options.credentials);
  let closing: Promise<void> | undefined;

  async function use<R>(operation: string, f: (t: Transport) => Promise<R>): Promise<R> {
    if (closing) throw new StralforsError('config', { operation, field: 'client' });
    const slot = current;
    slot.calls++;
    try {
      return await f(slot.transport);
    } finally {
      if (--slot.calls === 0 && slot !== current) void slot.transport.close().catch(() => {});
    }
  }
  const request: Transport['request'] = <T>(req: TransportRequest<T>, opts?: CallOptions) => use(req.operation, (t) => t.request(req, opts));

  return {
    environment: resolved.environment,
    scopes: (opts = {}) => use('scopes', (t) => t.scopes(opts.signal)),
    setCredentials(credentials) {
      if (closing) throw new StralforsError('config', { operation: 'setCredentials', field: 'client' });
      const next = open(credentials, 'setCredentials');
      const old = current;
      current = next;
      if (old.calls === 0) void old.transport.close().catch(() => {});
    },
    close: () => (closing ??= current.transport.close()),
    omni: {
      apiInfo: (opts) => request({ operation: 'omni.apiInfo', method: 'GET', path: ENDPOINTS.omni.apiInfo, schema: apiInfoSchema }, opts),
      invoices: omniDocuments(request, 'invoices', resolved, { example: invoiceExampleSchema, templates: templatesSchema }),
      letters: omniDocuments(request, 'letters', resolved, { example: letterExampleSchema, templates: templatesSchema }),
    },
    catalog: catalogApi(request),
    lookup: lookupApi(request),
    tracking: trackingApi(request),
  };
}
