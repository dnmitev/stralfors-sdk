# Contract: Public API

**Feature**: [../spec.md](../spec.md) | Entities: [../data-model.md](../data-model.md)

TypeScript signatures of the package's public surface. Bodies are not part of the contract. The
committed API Extractor report (`etc/stralfors-sdk.api.md`) becomes the source of truth once code
exists; this file is the design target.

## Entry points

| Import | Contents |
|---|---|
| `@dnmitev/stralfors-sdk` | `createClient`, errors, `isStralforsError`, constants (incl. `VERSION`), types |
| `@dnmitev/stralfors-sdk/helpers` | optional helpers (local check, lookup and tracking mapping, wait, formatting) |

Both are available through `import` (ESM) and `require` (CommonJS) with their own declarations.

## Client

```ts
export function createClient(options: ClientOptions): StralforsClient; // throws StralforsError kind 'config'

export interface StralforsClient {
  readonly environment: 'test' | 'prod';
  scopes(opts?: CallOptions): Promise<string[]>;           // fetches a token if none cached
  setCredentials(credentials: Credentials): void;          // FR-004; throws 'config'
  close(): Promise<void>;                                  // closes the connection pool

  omni: {
    apiInfo(opts?: CallOptions): Promise<ApiInfo>;
    invoices: OmniDocumentApi<InvoiceDocument, InvoiceTemplate>;
    letters: OmniDocumentApi<LetterDocument, LetterLayout, 'layoutStandardId'>;
  };
  lookup: {
    start(req: LookupRequest, opts?: CallOptions): Promise<LookupStarted>;
    read(correlationId: string, opts?: CallOptions): Promise<LookupRead>;
    startExtended(req: ExtendedLookupRequest, opts?: CallOptions): Promise<LookupStarted>;
    readExtended(correlationId: string, opts?: CallOptions): Promise<ExtendedLookupRead>;
  };
  tracking: {
    search(query: TrackQuery, opts?: CallOptions): Promise<TrackPage>;
    history(documentId: string, opts?: CallOptions): Promise<DocumentHistory>;
  };
}

export interface OmniDocumentApi<D, T, K extends 'templateStandardId' | 'layoutStandardId' = 'templateStandardId'> {
  channels(q?: { actionId?: string }, opts?: CallOptions): Promise<ChannelList>; // labelled 'client' | 'agreement'
  templates(opts?: CallOptions): Promise<T[]>;   // layouts for letters
  // K is 'templateStandardId' for invoices, 'layoutStandardId' for letters; the other key is rejected
  rules(q: { channel: string; emailTemplateStandardId?: number; required?: boolean } & { [P in K]?: number }, opts?: CallOptions): Promise<RulesResponse>; // K defaults to 0
  example(q: { channels: string | string[]; defaultChannel?: string } & { [P in K]?: number }, opts?: CallOptions): Promise<SendRequest<D>>; // full send request, placeholder ids: never send as-is
  validate(req: SendRequest<D>, opts?: CallOptions): Promise<ValidateResult>;   // always a dry run
  send(req: SendRequest<D>, opts?: CallOptions & { test?: boolean }): Promise<SendReceipt>; // never stores the document
}

export interface ChannelList { scope: 'client' | 'agreement'; channels: OmniChannelName[]; unknown: string[] }
```

`TrackQuery` is a union so a query with zero or several keys does not compile:

```ts
type TrackQuery = TrackPaging & (
  | { invoiceNumber: string; extDocumentId?: never; documentId?: never }
  | { extDocumentId: string; invoiceNumber?: never; documentId?: never }
  | { documentId: string; invoiceNumber?: never; extDocumentId?: never }
);
```

## Helpers (`/helpers`)

```ts
export function parseRules(res: RulesResponse): Rule[];
export function localCheck(document: unknown, rules: readonly Rule[], today?: Date): Finding[];
// `document` is the document object (request.document), not the send request; Finding.path is the rule's
// jsonPath with concrete indices (`document.invoice.paymentMeans[1].paymentId`), which differs from the
// server's Violation.path (no `document.` prefix). Child rules of a dependency apply only when the parent
// value is present; children named by an AnyRequired parent are exempt from their own Required check.
// An empty string counts as absent for every kind except Required. Key lookup for Required, exclusivity
// and the walk is case-insensitive on own keys; value checks use the exact key.
export function hintsFor(rule: Rule): string[];

export function mapLookup(candidates: readonly string[], read: LookupRead & { state: 'done' }): { results: LookupChannelResult[]; unrecognised: number };
export function mapExtendedLookup(referenceIds: readonly string[] | undefined, read: ExtendedLookupRead & { state: 'done' }): ExtendedLookupResult;
export function waitForLookup<R extends LookupRead | ExtendedLookupRead>(read: (opts: CallOptions) => Promise<R>, o?: { attempts?: number; intervalMs?: number; signal?: AbortSignal }): Promise<R>; // defaults 10, 1000

export function channelOutcome(status: string): Outcome;
export function trackedDocument(raw: TrackedDocumentRaw): TrackedDocument; // allow-list, last channel decides
export function latestDocument(documents: readonly TrackedDocumentRaw[]): TrackedDocumentRaw | undefined; // latest lastChange, else last in order (FR-043)

export function formatTimestamp(d: Date): string;          // YYYY-MM-DDTHH:mm:ssZ
export function digitsOnly(s: string): string;             // strips spaces and dashes
export function pdfAttachment(bytes: Uint8Array, filename: string): { object: EmbeddedDocumentBinaryObject; sha256: string; size: number };
```

## Constants

```ts
export const VERSION: string;                    // package version, from package.json at build time
export const BASE_URLS: { readonly test: string; readonly prod: string };
export const ENDPOINTS: { readonly token: string; readonly omni: {...}; readonly lookup: {...}; readonly tracking: {...} };
export const OMNI_CHANNELS: readonly OmniChannelName[];
export const LOOKUP_CHANNELS: readonly ['Kivra', 'Billo', 'eInvoiceB2C', 'eInvoiceB2B'];
export const INVOICE_TYPE_CODES, PAYMENT_MEANS_CODES, SCHEME_IDS, POSTAL_CLASSES,
             TEMPLATE_STANDARD_IDS, TRACKING_STATUSES, API_LIFECYCLE_STATES; // FR-037
export const ERROR_KINDS: readonly StralforsErrorKind[];
```

## Endpoints used

| Operation | Method | Path (on the environment host) |
|---|---|---|
| token | POST | `/v1/oidc/token` |
| apiInfo | GET | `/rest/outputmanagement/apiomni/v2/apiinfo` |
| channels | GET | `/rest/outputmanagement/apiomni/v2/{invoices\|letters}/channels` |
| templates / layouts | GET | `/rest/outputmanagement/apiomni/v2/invoices/templates`, `/letters/layouts` |
| rules | GET | `/rest/outputmanagement/apiomni/v2/{invoices\|letters}/rules` |
| example | GET | `/rest/outputmanagement/apiomni/v2/{invoices\|letters}/document` |
| validate | PUT | `/rest/outputmanagement/apiomni/v2/{invoices\|letters}/validate?test=true` |
| send | POST | `/rest/outputmanagement/apiomni/v2/{invoices\|letters}/{true\|false}` |
| lookup start / read | POST / GET | `/rest/outputmanagement/channellookup/v1/lookup`, `/lookup/{id}` |
| extended start / read | POST / GET | `/rest/outputmanagement/channellookup/v1/extendedlookup`, `/extendedlookup/{id}` |
| tracking search | GET | `/rest/outputmanagement/tracktrace/v1/document/documents` |
| tracking history | GET | `/rest/outputmanagement/tracktrace/v1/document/{documentId}/documentinfohistory` |

## 401 replay and retries

| Operation | Repeated once after 401 with a fresh token |
|---|---|
| all GETs, validate, lookup start, extended start | yes |
| send | never |

No other automatic retries (FR-002, spec assumptions).

## Observability recipes (documentation, not code)

| Metric | Type | Attributes | Source |
|---|---|---|---|
| `stralfors.client.request.duration` | histogram (ms) | `operation`, `http.status`, `error.kind`, `retried` | `onEvent` |
| `stralfors.client.request.errors` | counter | `operation`, `error.kind` | `onEvent` with `errorKind` |

Recipes for OpenTelemetry metrics and `prom-client` live in the logging-and-tracing guide and are
compiled in CI. HTTP spans come from the OpenTelemetry undici instrumentation. A separate optional
package can automate this later; the core never depends on OpenTelemetry or Prometheus clients.
