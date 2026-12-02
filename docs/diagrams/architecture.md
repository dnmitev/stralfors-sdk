# Architecture (partly implemented)

Status: **implemented** after phase 02: credentials, options and constants (`src/credentials.ts`,
`src/config.ts`, `src/constants.ts`), the transport (`src/transport/*`) and the error model
(`src/errors/*`). **Planned**: the client, Omni, Channel Lookup, Track & Trace, schemas and the
helpers entry. Planned nodes carry "(planned)".

Shows: the consumer-facing entry points, the client and its modules, the transport layer, the
error model and the vendor APIs it calls.

Covers: FR-002, FR-003, FR-004, FR-009, FR-013, FR-014, FR-035..FR-039, SC-006; ADR 0002, 0003,
0005, 0008, 0011, 0017, 0018, 0019, 0025, 0026.

Drawn from: `specs/001-sdk-core/plan.md` (Project Structure), `specs/001-sdk-core/contracts/public-api.md`,
`specs/001-sdk-core/research.md` (R1, R4, R9, R16). Code paths: `src/transport/*`, `src/errors/*`, `src/credentials.ts`, `src/config.ts`,
`src/constants.ts`; the rest of `src/**` is planned.

```mermaid
flowchart LR
  app([Application])

  subgraph pkg["stralfors-sdk"]
    direction LR
    root["Root entry<br/>src/index.ts<br/>createClient, errors, constants, types"]
    helpers["/helpers entry (planned)<br/>src/helpers/*<br/>local check, lookup and tracking mapping,<br/>wait, formatting"]

    subgraph client["Client src/client.ts (planned)"]
      creds["Credentials<br/>src/credentials.ts"]
      omni["Omni invoices + letters (planned)<br/>src/omni/*"]
      lookup["Channel Lookup (planned)<br/>src/lookup/*"]
      tracking["Track & Trace (planned)<br/>src/tracking/api.ts"]
    end

    subgraph transport["Transport src/transport/*"]
      req["request.ts<br/>serialise body, timeout, abort,<br/>401 replay allow-list, onEvent"]
      token["token.ts<br/>shared cache, single in-flight fetch"]
      agent["agent.ts<br/>undici Agent with client certificate,<br/>size limit, reset classification"]
    end

    schemas["Schemas src/schemas/* (planned)<br/>zod typed against src/types"]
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

Rich view: [architecture.html](architecture.html) (Archify 3.2.0, Apache-2.0; candidate in [architecture.archify.json](architecture.archify.json)). Automated checks passed; not visually reviewed. The Mermaid above is the source of truth; the rich view still shows the phase-01 plan and was not
regenerated for phase 02.
