# Send sequence with outcomes (planned)

Status: **planned**. Not implemented yet.

Shows: one `omni.invoices.send()` (or `letters.send()`) call from local checks to the receipt,
and which failures report outcome `not_sent` versus `unknown`. Send is never retried, not even
after a 401.

Covers: FR-002, FR-008, FR-009, FR-026, FR-042; ADR 0008, 0009, 0012, 0022.

Drawn from: `specs/001-sdk-core/contracts/public-api.md` (send, 401 replay),
`specs/001-sdk-core/contracts/errors.md` (Send outcome), `specs/001-sdk-core/research.md` (R4, R5,
R19). Code paths: `src/omni/documents.ts`, `src/omni/checks.ts`, `src/transport/*` (planned).

```mermaid
sequenceDiagram
  autonumber
  participant App as Application
  participant Omni as OmniDocumentApi.send
  participant Tok as Token source
  participant Req as Request pipeline
  participant API as Vendor Omni v2

  App->>Omni: send(request, { signal?, timeoutMs?, test? })
  Omni->>Omni: automatic checks, digests, maxRequestBytes
  alt local check fails or body too large
    Omni-->>App: request_invalid, outcome not_sent
  end
  Omni->>Tok: token (cached or shared fetch)
  Tok-->>Omni: access token
  Omni->>Req: POST /{invoices|letters}/{test}
  alt aborted before body handed to socket
    Req-->>App: cancelled, outcome not_sent
  end
  Req->>API: request body over mTLS
  alt 2xx
    API-->>Req: response
    Req-->>App: SendReceipt (with SHA-256 and size per attachment)
  else 4xx (400, 401, 403, 404, 409)
    API-->>Req: error response
    Req-->>App: matching kind, outcome not_sent (no 401 replay)
  else 5xx, timeout, reset, abort after body left
    Req-->>App: upstream / timeout / cancelled, outcome unknown
    Note over App: unknown + retryable: resend with same consignment id;<br/>a later conflict means already received
  end
```

Rich view: [send-sequence.html](send-sequence.html) (Archify 3.2.0, Apache-2.0; candidate in [send-sequence.archify.json](send-sequence.archify.json)). Automated checks passed; not visually reviewed. The Mermaid above is the source of truth.
