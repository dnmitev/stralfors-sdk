# Architecture

Status: **implemented** (phases 01 to 10, release 0.1.0): credentials, options and constants (`src/credentials.ts`,
`src/config.ts`, `src/constants.ts`), the transport (`src/transport/*`), the error model
(`src/errors/*`), the client (`src/client.ts`), the Omni read operations, validate and send (`src/omni/documents.ts`), attachment digests
(`src/omni/attachments.ts`), the automatic request checks (`src/omni/checks.ts`), their schemas
(`src/schemas/omni.ts`), the format helpers (`src/helpers/format.ts`), the rules request and the
rule parser and offline check (`src/helpers/rules.ts`, `src/helpers/local-check.ts`), Channel Lookup
(`src/lookup/*`, `src/schemas/lookup.ts`) and the lookup mapping and wait helpers
(`src/helpers/lookup-map.ts`, `src/helpers/wait.ts`), Track & Trace (`src/tracking/api.ts`,
`src/schemas/tracking.ts`) and the tracking outcome helper (`src/helpers/tracking-map.ts`).

Shows: the consumer-facing entry points, the client and its modules, the transport layer, the
error model and the vendor APIs it calls.

Covers: FR-002, FR-003, FR-004, FR-009, FR-013, FR-014, FR-017..FR-023, FR-026, FR-035..FR-039, SC-005, SC-006; ADR 0002, 0003,
0005, 0007, 0008, 0011, 0012, 0017, 0018, 0019, 0022, 0025, 0026, 0029, 0030, 0031, 0032, 0033, 0034, 0035, 0036, 0037, 0038, 0039, 0040, 0041, 0042, 0044.

Drawn from: `specs/001-sdk-core/plan.md` (Project Structure), `specs/001-sdk-core/contracts/public-api.md`,
`specs/001-sdk-core/research.md` (R1, R4, R9, R16). Code paths: `src/client.ts`, `src/omni/documents.ts`, `src/omni/attachments.ts`, `src/omni/checks.ts`, `src/helpers/format.ts`, `src/helpers/rules.ts`, `src/helpers/local-check.ts`, `src/schemas/omni.ts`, `src/types/omni.ts`, `src/lookup/*`, `src/schemas/lookup.ts`, `src/helpers/lookup-map.ts`, `src/helpers/wait.ts`, `src/tracking/api.ts`, `src/schemas/tracking.ts`, `src/helpers/tracking-map.ts`,
`src/transport/*`, `src/errors/*`, `src/credentials.ts`, `src/config.ts`, `src/constants.ts`.

```mermaid
flowchart LR
  app([Application])

  subgraph pkg["stralfors-sdk"]
    direction LR
    root["Root entry<br/>src/index.ts<br/>createClient, errors, constants, types"]
    helpers["/helpers entry<br/>src/helpers/*<br/>formatTimestamp, pdfAttachment,<br/>parseRules, localCheck (node:vm);<br/>mapLookup, mapExtendedLookup, waitForLookup;<br/>channelOutcome, trackedDocument (allow-list)"]

    subgraph client["Client src/client.ts<br/>scopes, setCredentials (pool swap), close"]
      creds["Credentials<br/>src/credentials.ts"]
      omni["Omni src/omni/documents.ts<br/>apiInfo; invoices + letters:<br/>channels, templates (layouts), example, rules,<br/>validate (dry run, throw-away id),<br/>send (no replay, outcome, receipt)"]
      digests["Attachment digests src/omni/attachments.ts<br/>SHA-256 + size, no storage"]
      checks["Request checks src/omni/checks.ts<br/>FR-008 fields + IsoDate fields<br/>one request_invalid"]
      lookup["Channel Lookup src/lookup/*<br/>start, read, startExtended, readExtended<br/>local checks, UUID-checked ids,<br/>pending via fallback hook"]
      tracking["Track & Trace src/tracking/api.ts<br/>search (exactly one key), history<br/>raw answers, encoded id"]
    end

    subgraph transport["Transport src/transport/*"]
      req["request.ts<br/>serialise body, size limit, timeout, abort,<br/>401 replay allow-list, fallback hook,<br/>abort check before body-sent mark,<br/>send outcome, onEvent"]
      token["token.ts<br/>shared cache, single in-flight fetch"]
      agent["agent.ts<br/>undici Agent with client certificate,<br/>size limit, reset classification"]
    end

    schemas["Schemas src/schemas/*<br/>zod typed against src/types<br/>omni.ts, lookup.ts, tracking.ts"]
    errors["Errors src/errors/*<br/>StralforsError, kinds, redaction"]
  end

  subgraph vendor["Vendor API host (test | prod)"]
    oidc["/v1/oidc/token"]
    apiomni["Omni v2"]
    apicl["Channel Lookup v1"]
    apitt["Track & Trace v1"]
  end

  app --> root
  app -.optional.-> helpers
  root --> client
  creds --> agent
  omni --> checks
  omni --> digests
  checks --> errors
  omni --> req
  lookup --> req
  tracking --> req
  req --> token
  req --> agent
  token --> agent
  req --> schemas
  req --> errors
  schemas --> errors
  agent -- mTLS --> oidc
  agent -- mTLS --> apiomni
  agent -- mTLS --> apicl
  agent -- mTLS --> apitt
  req -. "onEvent (no payloads)" .-> app
```

Rich view: [architecture.html](architecture.html) (Archify 3.2.0, Apache-2.0; candidate in [architecture.archify.json](architecture.archify.json)). Regenerated in phase 10 at a higher level than the
Mermaid (one node for the client operations); automated checks passed, not visually reviewed. The
Mermaid above is the source of truth. Local check decision flow: [local-check.md](local-check.md).
Lookup lifecycle: [lookup-lifecycle.md](lookup-lifecycle.md).
Tracking outcome: [tracking-outcome.md](tracking-outcome.md).
