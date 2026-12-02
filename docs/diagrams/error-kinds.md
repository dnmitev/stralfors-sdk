# Error kinds

Status: **implemented** for transport and HTTP mapping (phase 02), and the automatic request
checks (`request_invalid`) and `not_dry_run` (phase 04). `token_format`, the request size limit
(`request_invalid`, FR-042) and the send `attachments` field are **planned** (later phases).

Shows: which failure becomes which `StralforsError` kind, and whether it is retryable.

Covers: FR-006, FR-008, FR-010, FR-024, FR-025, FR-027, FR-028, FR-032; ADR 0006, 0011, 0025, 0027, 0028, 0030, 0031;
drift D-TLS-RESET, D-ROUTE-404, D-OMNI-FAULT-PARAMS, D-OMNI-PROBLEM-DETAILS, D-OMNI-TIMESTAMP.

Drawn from: `src/errors/error.ts`, `src/omni/checks.ts`, `src/omni/documents.ts`, `src/errors/map.ts`, `src/transport/agent.ts`,
`src/transport/request.ts`, `src/transport/token.ts`, `specs/001-sdk-core/contracts/errors.md`.

```mermaid
flowchart LR
  subgraph local["Before the network"]
    opt[bad options or credentials] --> config
    body[body will not serialise] --> request_invalid
    chk["validate/send check fails<br/>(all failing field paths, no values)"] --> request_invalid
  end

  subgraph net["Connection"]
    tlserr[TLS or certificate error code] --> tls
    reset{reset before first<br/>HTTP response?}
    reset -- yes --> tls
    reset -- no --> upstream
    callerabort[caller signal] --> cancelled
    deadline[call timeout] --> timeout
    big[response over maxBodyBytes] --> too_large
  end

  subgraph tok["Token endpoint"]
    t4[400 / 401 / 403] --> auth
    tbad[malformed token body] --> schema
  end

  subgraph http["API status (body parsed, content type ignored)"]
    s400{400 has compositeFault?}
    s400 -- yes --> validation_failed
    s400 -- no --> bad_request
    s401[401 after replay rules] --> auth
    s403[403] --> forbidden
    s404{404 body is JSON?}
    s404 -- yes --> agreement_not_found
    s404 -- no --> route_not_found
    s409[409] --> conflict
    s429[429, strict Retry-After] --> rate_limited
    sother[5xx, 408, other] --> upstream
    shape[2xx shape mismatch] --> schema
    prodtest["PROD validate answer<br/>without isTest === true"] --> not_dry_run
  end

  classDef retry fill:#e6f4ea,stroke:#2e7d32
  class upstream,timeout,rate_limited retry
```

Green kinds are `retryable: true`; all others are false. Every error carries a fixed message,
`operation`, and `status` when there was a response. Raw vendor text (`faults`, `errors`, `detail`,
`actionId`, `rawBody`) is non-enumerable. Recognise errors with `isStralforsError()`, which checks
a `Symbol.for` brand and works across the ESM and CommonJS builds.
