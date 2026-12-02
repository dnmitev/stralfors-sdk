# Send sequence with outcomes

Status: **implemented** (phase 05; pre-mark abort check phase 09).

Shows: one `omni.invoices.send()` (or `letters.send()`) call from local checks to the receipt,
and which failures report outcome `not_sent` versus `unknown`. Send is never retried, not even
after a 401, so every failure path makes at most one API request.

Covers: FR-002, FR-008, FR-009, FR-026, FR-042; ADR 0008, 0009, 0012, 0022, 0025, 0030, 0032, 0042;
drift D-OMNI-SEND-NO-ID, D-OMNI-DUPLICATE-WINDOW, D-OMNI-PROD-TEST-FLAG-REAL.

Drawn from: `specs/001-sdk-core/contracts/errors.md` (Send outcome). Code paths:
`src/omni/documents.ts` (send), `src/omni/attachments.ts`, `src/omni/checks.ts`,
`src/transport/request.ts`, `src/transport/token.ts`.

```mermaid
sequenceDiagram
  autonumber
  participant App as Application
  participant Omni as OmniDocumentApi.send
  participant Req as Request pipeline
  participant Tok as Token source
  participant API as Vendor Omni v2

  App->>Omni: send(request, { signal?, timeoutMs?, test? })
  Omni->>Omni: attachment digests (SHA-256, size)
  Omni->>Omni: test is boolean? automatic checks
  alt test not boolean
    Omni-->>App: config, outcome not_sent
  else check fails
    Omni-->>App: request_invalid, outcome not_sent
  end
  Omni->>Req: POST /{invoices|letters}/{true|false}
  Req->>Req: serialise body, maxRequestBytes
  alt does not serialise (cycle, BigInt) or too large
    Req-->>App: request_invalid, outcome not_sent
  end
  Req->>Tok: token (cached or shared fetch)
  alt token error, or abort or timeout while waiting
    Tok-->>App: auth / timeout / cancelled, outcome not_sent
  end
  Tok-->>Req: access token
  alt signal already aborted (cached token resolves anyway)
    Req-->>App: cancelled, outcome not_sent
  end
  Note over Req: body-sent mark: from here the body may have left
  Req->>API: request body over mTLS (once, no 401 replay)
  alt 201
    API-->>Req: 201 (no document id)
    Req-->>App: SendReceipt: consignmentId, externalDocId, attachments
  else other 2xx
    API-->>Req: 200, 202, ...
    Req-->>App: upstream, outcome unknown
  else 4xx (400, 401, 403, 404, 409)
    API-->>Req: error response
    Req-->>App: matching kind, outcome not_sent
  else 5xx, timeout, reset, abort after the mark
    Req-->>App: upstream / timeout / cancelled, outcome unknown
    Note over App: unknown + retryable: resend with same consignment id;<br/>a later conflict means already received
  end
```

Every send error carries `outcome` and `attachments`; the call's `onEvent` record carries the same
`attachments`. A connect or TLS failure after the mark is reported `unknown` although nothing left
(safe: a resend gets `conflict` at worst). `test: true` is still a real send on PROD.

Rich view: [send-sequence.html](send-sequence.html) (Archify 3.2.0, Apache-2.0; candidate in [send-sequence.archify.json](send-sequence.archify.json)). Automated checks passed; not visually reviewed. The Mermaid above is the source of truth; the rich view still shows the phase-01 plan
(no token-step outcomes, no non-201 branch, no pre-mark abort check) and was not regenerated
for phase 05 or 09.
