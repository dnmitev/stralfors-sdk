# Architecture (planned)

Status: **planned**. Only the package skeleton and `VERSION` export exist (phase 01). Everything
below is the design target from the plan.

Shows: the consumer-facing entry points, the client and its modules, the transport layer, the
error model and the vendor APIs it calls.

Covers: FR-002, FR-003, FR-004, FR-009, FR-013, FR-014, FR-035..FR-039, SC-006; ADR 0002, 0003,
0005, 0008, 0011, 0017, 0018, 0019.

Drawn from: `specs/001-sdk-core/plan.md` (Project Structure), `specs/001-sdk-core/contracts/public-api.md`,
`specs/001-sdk-core/research.md` (R1, R4, R9, R16). Code paths: `src/**` (planned).

```mermaid
flowchart LR
  app([Application])

  subgraph pkg["stralfors-sdk (planned)"]
    direction LR
    root["Root entry<br/>src/index.ts<br/>createClient, errors, constants, types"]
    helpers["/helpers entry<br/>src/helpers/*<br/>local check, lookup and tracking mapping,<br/>wait, formatting"]

    subgraph client["Client src/client.ts"]
      creds["Credentials<br/>src/credentials.ts"]
      omni["Omni invoices + letters<br/>src/omni/*"]
      lookup["Channel Lookup<br/>src/lookup/*"]
      tracking["Track & Trace<br/>src/tracking/api.ts"]
    end

    subgraph transport["Transport src/transport/*"]
      req["request.ts<br/>timeout, size limit, abort,<br/>401 replay, onEvent"]
      token["token.ts<br/>shared cache, single in-flight fetch"]
      agent["agent.ts<br/>undici Agent with client certificate"]
    end

    schemas["Schemas src/schemas/*<br/>zod typed against src/types"]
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

Rich view: [architecture.html](architecture.html) (Archify 3.2.0, Apache-2.0; candidate in [architecture.archify.json](architecture.archify.json)). Automated checks passed; not visually reviewed. The Mermaid above is the source of truth.
