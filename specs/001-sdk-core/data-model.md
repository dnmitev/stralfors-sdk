# Data Model: Stralfors SDK Core

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-12-02

Types are hand-written (constitution I). Field names follow the API's JSON (camelCase). "Lenient"
means unknown fields are kept and inconsistent fields accept `null`. Every constraint below cites
the requirement or drift entry it comes from.

## Client configuration

### ClientOptions

| Field | Type | Rules |
|---|---|---|
| `environment` | `'test' \| 'prod'` | required; picks the base URL (FR-001, FR-035) |
| `credentials` | `Credentials` | required; validated at creation (FR-001) |
| `baseUrl` | `string` | optional override, must be `https:` (FR-035) |
| `ca` | `string \| Uint8Array` | optional extra trust anchor (tests, proxies) |
| `timeoutMs` | `number` | default 30 000, > 0 (FR-039) |
| `maxBodyBytes` | `number` | default 4 194 304, > 0 (FR-039) |
| `onEvent` | `(e: RequestEvent) => void` | optional observability hook (FR-027) |
| `maxRequestBytes` | `number` | optional; off by default; send/validate body limit (FR-042) |

### Credentials

| Field | Type | Rules |
|---|---|---|
| `clientId` | `string` | non-empty; never logged |
| `clientSecret` | `string` | non-empty; never logged |
| `cert` | `{ path: string } \| string \| Uint8Array` | PEM; readable; not expired (FR-001) |
| `key` | `{ path: string } \| string \| Uint8Array` | PEM; opens with `passphrase`; matches `cert` |
| `passphrase` | `string` | optional |

### CallOptions (every operation)

`{ signal?: AbortSignal; timeoutMs?: number; maxBodyBytes?: number }` (FR-026, FR-039).

### RequestEvent

`{ operation, method, status?, durationMs, errorKind?, retried: boolean, attachments?:
AttachmentDigest[] }` (attachments on send only): no URL query, no headers, no body, no ids
(FR-027).

## Token

| Field | Type | Notes |
|---|---|---|
| `scopes` | `string[]` | from claim `scope`, array or space-separated (FR-003) |
| `expiresAt` | `number` (epoch ms) | from `exp` claim or `expires_in` |

State: `empty → fetching → valid → (expiring | evicted-on-401) → fetching`. One `fetching` at a
time per client (SC-006).

## API Omni

### DocumentType

`'invoices' | 'letters'` (FR-005, R14).

### SendRequest&lt;D&gt; (validate and send)

| Field | Type | Rules |
|---|---|---|
| `actionId` | `string` | required UUID (FR-008; D-OMNI-MISSING-ACTION-ID) |
| `consignmentId` | `string` | required, 10–50 chars (FR-008); validate replaces it (FR-007) |
| `document.documentHeader` | `DocumentHeader` | required |
| `document.invoice` / `document.letter` | `Invoice` / `Letter` | required for the document type |

### DocumentHeader (selected fields; full type covers every channel, FR-036)

| Field | Type | Rules |
|---|---|---|
| `timeStamp` | `string` | `YYYY-MM-DDTHH:mm:ssZ`, no ms, no offset (FR-008; D-OMNI-TIMESTAMP) |
| `channelPriority` | `OmniChannel[]` | exact casing; contract decides validity (D-OMNI-CHANNEL-CASING) |
| `templateParameter` | `{ standardId?: 0 \| 2 \| 3; customId?; logotype? }` | `standardId` and `customId` exclusive |
| `channelMetadata` | per-channel objects keyed by lowerCamelCase metadata keys, not channel names (invoice: eBrevWeMail, weMailNO, eMail, eInvoice, kivra, digipost, custom, sms, edi; letter: physicalMail, custom, minaMeddelanden, eMail, kivra) | channel rules via rule tree |
| `sTT.externalDocId` | `string` | `^[a-zA-Z0-9-_.]+$`; the caller's tracking reference (Story 3 #6) |
| `customData` | `{ key; value }[]` | key `^[a-zA-Z0-9_]+$`, unique |

### Invoice (selected fields)

Parties (`accountingSupplierParty`, `buyerCustomerParty`, …) with `postalAddress`, `contact`,
`partyIdentification`, `partyLegalEntity`, `partyTaxScheme`; `invoiceTypeCode`, `issueDate`,
`paymentMeans[]`, `taxTotal`, `legalMonetaryTotal`, `additionalDocumentReference[]` (with
`attachment.embeddedDocumentBinaryObject { filename, mimeCode, value }`), `billingReference[]`.
Date fields typed as `IsoDate` (`YYYY-MM-DD`, checked by FR-008).

### Letter

Letter body type for the letters endpoints; same header. Shape hand-written from the public
developer portal; marked "invoice-observed behaviour assumed" until the live check (R14).

### SendResult / send errors

- Success: `SendReceipt { status: 'accepted'; consignmentId: string; externalDocId?: string;
  attachments: AttachmentDigest[] }` (FR-009).
- `AttachmentDigest { filename: string; sha256: string /* hex */; size: number /* decoded bytes */ }`,
  computed from every `embeddedDocumentBinaryObject.value` in the body as sent.
- Every error from `send` has `outcome: 'not_sent' | 'unknown'` and `attachments:
  AttachmentDigest[]` (FR-009, FR-031).

### ValidateResult

`{ ok: true; consignmentIdUsed: string; guid?: string; isTest?: boolean; document?: object }`;
response may arrive as a JSON string and is unwrapped (FR-010; D-OMNI-DOUBLE-ENCODED).

### ApiInfo

`{ name?: string; version?: string; status?: ApiLifecycle }` with
`ApiLifecycle = 'active' | 'deprecated' | 'retired' | (string & {})` (FR-037).

## Rules and local check

### Rule

| Field | Type |
|---|---|
| `id` | `string` |
| `tag` | `string \| null` |
| `parameter` | `string` (PascalCase, `[]` for arrays) |
| `jsonPath` | `string` (derived, camelCase) (FR-012) |
| `criteria` | `Criterion[]` |
| `expectedPattern`, `exampleValue` | `string \| null` |
| `dependencyOperator` | `'AnyRequired' \| 'AllRequired' \| null` |
| `dependsOn` | `string[]` (rule ids; tree depth ≤ 1) |

### Criterion

Discriminated union on `kind`: the known kinds (required, optional, required_when,
optional_when, invalid_when, array, array_items, valid_items, valid_templates, valid_channels,
valid_default_channel, exact_casing, numeric, decimal, min_value, max_value, max_count, unique,
date_not_past, start_not_after_end_date, start_not_after_end_time, file_name, exclusive,
has_dependencies, validation_criteria, pattern) plus `{ kind: 'unknown'; raw: string }`.

### Finding / Violation

| Field | Type |
|---|---|
| `ruleId` | `string \| undefined` |
| `tag` | `string \| undefined` |
| `path` | `string` (JSON path) |
| `criteria` | `string[]` (vendor rule text, engine exception text removed) |
| `serverFault` | `true \| undefined` (FR-024 Story 2 #6) |
| `message` | fixed template (findings only) |

## Channel Lookup

| Entity | Fields | Rules |
|---|---|---|
| `LookupRequest` | `channels: LookupChannel[]` (1–4), `candidates: string[]` (1–1000, each 1–40 chars) | FR-018 |
| `LookupStarted` | `correlationId: string` (UUID, any case) | |
| `LookupRead` | `{ state: 'done'; customerId?; results: { channel; matchedCandidates: string[]; error: string \| null }[] } \| { state: 'pending' }` | 404 = pending (FR-017) |
| `ExtendedLookupRequest` | `candidates: { referenceId (1–100, unique); kivraRecipient?; billoRecipient?; einvoiceB2CRecipient?; einvoiceB2BRecipient? }[]` (1–1000, at least one recipient each), `subCustomers?: string[]` | FR-018 |
| `ExtendedLookupRead` | `{ state: 'done'; candidates: { referenceId; availableInChannels; notAvailableInChannels }[]; channelErrors: { channel; error }[] } \| { state: 'pending' }` | 400 "invalid lookup" = pending (FR-017) |
| `LookupChannel` | `'Kivra' \| 'Billo' \| 'eInvoiceB2C' \| 'eInvoiceB2B'` | FR-037 |

Helper outputs: `LookupChannelResult = { channel; available: boolean[] } | { channel; failed: true;
reason: 'not_configured' | 'error' }` (FR-019). `ExtendedLookupResult = { results: { referenceId; available: string[];
notAvailable: string[]; missing?: true }[]; failedChannels: { channel; reason }[] }`: a channel that failed
for the whole lookup is listed once in `failedChannels` and removed from every candidate's lists;
`missing` marks a requested reference id the server did not answer (FR-019).

## Track & Trace

| Entity | Fields | Rules |
|---|---|---|
| `TrackQuery` | exactly one of `invoiceNumber`, `extDocumentId`, `documentId`; optional `lastDocumentId`, `channelId` | XOR enforced in types (FR-031) and at runtime |
| `TrackPage` | `documents: TrackedDocumentRaw[]` (null read as `[]`), `lastDocuments: boolean` | D-TT-NULL-DOCUMENTS |
| `TrackedDocumentRaw` | full typed vendor document incl. optional `lastChange`, `fileId`, `documentKeyId` and `channels[] { channelId, channelName, status, statusComments?, deliveryTime?, pages? }` (FR-043) | raw; may hold recipient data (FR-023) |
| `DocumentHistory` | full typed vendor history | raw |

Helper outputs: `Outcome = 'delivered' | 'in_progress' | 'refused' | 'failed' | 'unknown'`;
`TrackedDocument { documentId?; outcome; channels: { channelId; channelName; status?; outcome }[] }` — `status` is the raw value only when it is a known status name or matches `^[A-Za-z]{1,64}$`, otherwise `'other'` (FR-022, Story 6 #7)
built from an allow-list; last channel decides the document outcome (FR-022, FR-023).
`latestDocument(documents)` returns the raw document a resend made current, or `undefined` for no documents (FR-043, D-TT-RESEND-NEW-DOCUMENT).

## Errors

See [contracts/errors.md](./contracts/errors.md).
