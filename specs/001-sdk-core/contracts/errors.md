# Contract: Errors

**Feature**: [../spec.md](../spec.md) | Decisions: [../research.md](../research.md) R2, R9

Every failure is a `StralforsError` (recognised with `isStralforsError(e)` across the ESM and
CommonJS builds). Consumers branch on `kind`. Adding a kind is a minor release, renaming or removing
one is major (constitution VI).

## Common fields

| Field | Type | Notes |
|---|---|---|
| `kind` | `StralforsErrorKind` | stable |
| `message` | `string` | fixed template; never vendor text, ids, headers or secrets |
| `operation` | `string` | e.g. `omni.invoices.send` |
| `status` | `number?` | HTTP status when there was a response |
| `traceId` | `string?` | from problem-details bodies |
| `retryable` | `boolean` | FR-025 |
| `outcome` | `'not_sent' \| 'unknown'` | present on every error thrown by `send` |
| `attachments` | `AttachmentDigest[]` | present on every error thrown by `send`; digests of the body as built |

Non-enumerable (readable by name, absent from spread, `Object.keys`, `JSON.stringify`,
`util.inspect`): `faults`, `errors`, `detail`, `actionId`, raw body text.

## Kinds

| Kind | Raised when | Retryable | Details |
|---|---|---|---|
| `config` | bad options or credentials at creation or in `setCredentials`; unsupported runtime; any call after `close()` (`field: 'client'`) | no | `field` |
| `tls` | TLS/certificate failure; reset before the first successful response | no | |
| `auth` | token endpoint refused (400/401/403); API 401 after the single replay | no | |
| `forbidden` | API 403 | no | |
| `agreement_not_found` | 404 with a JSON body | no | `actionId` (non-enumerable) |
| `route_not_found` | 404 with a non-JSON body | no | |
| `bad_request` | 400 problem-details (binding errors); any other 4xx not listed here (e.g. 405, 413, 415, 422) | no | `fields: string[]` (`$.` stripped, `dto` dropped when a field is named) |
| `validation_failed` | 400 with composite fault | no | `violations: Violation[]` |
| `conflict` | 409 duplicate consignment | no | window note in docs (35 days PROD, 7 TEST) |
| `rate_limited` | 429 | yes | `retryAfterMs?` |
| `upstream` | 5xx, 408, other non-4xx statuses; reset after a successful response | yes | |
| `timeout` | per-call timeout | yes | |
| `too_large` | body over the size limit | no | |
| `schema` | response shape not as expected | no | `paths: string[]` (no values) |
| `token_format` | reserved: not raised by this version; access token not parseable where a JWT is required | no | |
| `request_invalid` | local request check failed (FR-008, FR-018, FR-021) or body over `maxRequestBytes` (FR-042) | no | `fields: string[]`; for size: the limit is compared with the UTF-8 byte length of the serialised body, and `fields` names the attachments largest first as `<filename> (<n> bytes)`, n being the decoded size |
| `not_dry_run` | PROD validate answer does not prove a dry run | no | |
| `cancelled` | caller aborted | no | `outcome` for send |

## Send outcome

| Situation | Kind | `outcome` |
|---|---|---|
| local check failed / aborted before the body left | `request_invalid` / `cancelled` | `not_sent` |
| server answered any 4xx | matching kind | `not_sent` |
| timeout, reset, abort after the body left, 5xx | `timeout` / `upstream` / `cancelled` | `unknown` |

`unknown` plus `retryable` means: resend with the same consignment id; a later `conflict` means
"already received".
