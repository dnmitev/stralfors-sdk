# Phase 11 audit

## Rulings

### R1 (T132): existing "known status name kept as received" rows — AGREE (change rows)

Evidence: spec.md FR-022 and Story 6 #7 keep a raw status only when it is an exact known status name
or a single word of letters (1–64). src/helpers/tracking-map.ts:48 `safeStatus` tests
`EXACT.has(norm(status))`, `norm` strips all whitespace and lower-cases (:38), so padded and spaced
variants pass. That is wider than the spec and leaks free text shaped like a known name.

Ruling:
- "exact" means character-exact against `TRACKING_STATUSES` (src/constants.ts:80). No trimming, no
  case folding, no whitespace collapsing.
- A case variant of one word (`delivered`, `VERIFIEDDELIVERED`) still passes, but through the
  single-word rule, not as a known name.
- test/unit/tracking-map.test.ts:77: the test writer moves `'Verified Delivered'`, `' Rejected\t'` and
  `'Production file created'` out of the "kept as received" `it.each` into a case that expects
  `status: 'other'`. That case still asserts `outcome` is not `'unknown'`: classification stays
  case- and whitespace-insensitive (D-TT-STATUS-VOCABULARIES), so the assertion is kept, not weakened.
  `'Delivered'`, `'delivered'` and `'VERIFIEDDELIVERED'` stay as they are.
- Implementer note: every `TRACKING_STATUSES` entry is one word of letters, so after the fix the
  exact-name check adds nothing beyond `/^[A-Za-z]{1,64}$/`. Drop it, or keep it with a comment saying
  it guards a future multi-word name. Do not keep the `norm` form in `safeStatus`.
owner: test-writer (rows), implementer (src).

### R2 (T125): kind for unlisted 4xx — AGREE `bad_request`

Evidence: FR-025 sets `retryable` to true only for `timeout`, `rate_limited` and `upstream` (5xx, 408,
resets). src/errors/map.ts `default:` sends every other status to `upstream` (retryable), so a 405 or
422 tells `send` callers to resend, which contradicts FR-025. Other kinds checked:
- `too_large`: rejected. It is raised for response size (src/transport/agent.ts:66, template "The
  response exceeded the size limit."), so a 413 request-size refusal would get a false message.
- `validation_failed`: rejected. Its details are composite-fault `violations`, and those bodies are
  not present here.
- `request_invalid`: rejected. It is the local check, raised before any request.
- A new kind: not needed (YAGNI). It would be a minor release with no consumer asking for it.
`bad_request` is the non-retryable kind for "the server refused the request as sent", and its
template ("The request could not be read by the API.") fits.

Conditions:
- The implementer routes 4xx other than 400/401/403/404/408/409/429 to `bad_request` with `fields`
  always present (from problem-details `errors` when the body has them, else `[]`), the same shape as
  for 400. `errors` stays non-enumerable. 408 stays `upstream`, 5xx and other non-4xx stay `upstream`.
- contracts/errors.md: in the `bad_request` row, "Raised when" becomes "400 problem-details (binding
  errors); any other 4xx not listed here (e.g. 405, 413, 415, 422)". The `upstream` row becomes "5xx,
  408, other non-4xx statuses; reset after a successful response". The Send outcome row "server
  answered 4xx (400, 401, 403, 404, 409)" becomes "server answered any 4xx" with
  `outcome: not_sent`. This matches src/transport/request.ts:171, which already sets `not_sent` for
  every 4xx.
owner: implementer (src + contract).
