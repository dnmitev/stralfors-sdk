# Lookup lifecycle

Status: **implemented** (phase 07; unchanged through phase 10).

Shows: one Channel Lookup from local check to mapped answer, for the plain and the extended
variant. A read is either `pending` or `done`; pending is a typed result, not an error.
`waitForLookup` polls reads until done, the attempt limit, or an abort.

Covers: FR-017, FR-018, FR-019, FR-020, FR-028; ADR 0026, 0035, 0036, 0037, 0038; drift
D-LOOKUP-PENDING-404, D-LOOKUP-EXTENDED-PENDING-400, D-LOOKUP-ID-FORMAT, D-LOOKUP-MATCHED-ONLY,
D-LOOKUP-NOT-CONFIGURED, D-LOOKUP-EXTENDED-PROD-ONLY, D-ROUTE-404.

Drawn from: `src/lookup/api.ts`, `src/lookup/checks.ts`, `src/schemas/lookup.ts`,
`src/helpers/wait.ts`, `src/helpers/lookup-map.ts`, `src/transport/request.ts` (fallback hook).

## Lifecycle

```mermaid
flowchart TD
  req([LookupRequest or ExtendedLookupRequest]) --> chk{"local check<br/>FR-018"}
  chk -- fails --> inv["request_invalid<br/>top-level field names only"]
  chk -- ok --> start["start / startExtended<br/>POST, candidates in body only<br/>401 replay once (ADR 0026)"]
  start -- "2xx, id is a UUID" --> id["LookupStarted { correlationId }"]
  start -- "2xx, id not a UUID" --> sch["schema"]
  start -- "400" --> bad["bad_request<br/>fields cut to channels, candidates, subCustomers"]
  id --> wait["waitForLookup<br/>attempts 10, interval 1 s"]
  wait --> rd["read / readExtended<br/>GET, UUID-checked id in URL"]
  rd --> ans{answer}
  ans -- "2xx" --> done["{ state: 'done', ... }"]
  ans -- "plain: 404 with JSON body<br/>extended: 400 'invalid lookup'" --> pend["{ state: 'pending' }"]
  ans -- "other non-2xx" --> err["StralforsError<br/>(404 non-JSON: route_not_found)"]
  pend --> more{"attempts left?"}
  more -- "yes: sleep interval" --> rd
  more -- "no" --> last["returns last pending<br/>may be an unknown id: start again"]
  wait -. "abort at any point" .-> can["cancelled"]
  done --> map["mapLookup / mapExtendedLookup<br/>helpers, pure"]
  map --> plain["plain: one boolean per candidate per channel<br/>+ unrecognised count"]
  map --> ext["extended: available / notAvailable per referenceId<br/>missing; failedChannels listed once"]
  map --> rsn["failure reason: not_configured | error<br/>never the vendor sentence"]
```

## Read answer inside the transport

The fallback hook runs only on a non-2xx answer, after the 401 replay and before error mapping.

```mermaid
sequenceDiagram
  participant C as Caller
  participant L as lookup.read
  participant T as transport.request
  participant A as Channel Lookup API
  C->>L: read(correlationId)
  L->>L: correlationId is a UUID? else request_invalid
  L->>T: GET /lookup/{id}, fallback = pending check
  T->>A: GET with bearer token
  A-->>T: 401
  T->>T: evict token, replay once (GET)
  T->>A: GET with fresh token
  alt result ready
    A-->>T: 200 JSON
    T-->>L: done (schema checked)
  else not ready or unknown id
    A-->>T: 404 JSON (plain) or 400 "invalid lookup" (extended)
    T->>T: fallback returns pending, message dropped
    T-->>L: { state: 'pending' }
  else anything else
    A-->>T: other status
    T-->>L: StralforsError (mapped)
  end
  T-->>C: onEvent: status, no errorKind on pending
  L-->>C: LookupRead
```

Rich view: [lookup-lifecycle.html](lookup-lifecycle.html) (Archify 3.2.0, Apache-2.0; candidate in
[lookup-lifecycle.archify.json](lookup-lifecycle.archify.json)). It draws the first flowchart as
states. Automated checks passed; not visually reviewed. The Mermaid above is the source of truth.

The extended lookup is served only in PROD (D-LOOKUP-EXTENDED-PROD-ONLY); on another environment
the server's answer is reported as an error.
