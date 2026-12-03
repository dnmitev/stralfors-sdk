# Token lifecycle

Status: **implemented** (phase 02; cancellation rules phase 09; unchanged through phase 10).

Shows: how one client gets, shares, refreshes and drops its access token, and when a call is
replayed after a 401.

Covers: FR-002, FR-003, FR-026, SC-006; ADR 0008, 0009, 0026; drift D-TOKEN-BASIC,
D-TOKEN-GRANT-IGNORED, D-TOKEN-SCOPES.

Drawn from: `src/transport/token.ts`, `src/transport/request.ts`.

## Cache states

```mermaid
stateDiagram-v2
  [*] --> Empty
  Empty --> Fetching: get() and no fetch running
  Fetching --> Fetching: more get() calls join the same fetch
  Fetching --> Fresh: 200 with access_token and expires_in
  Fetching --> Empty: failure (auth, schema, upstream, tls, timeout)
  Fresh --> Fresh: get() before refreshAt returns the cached token
  Fresh --> Fetching: get() at or after refreshAt
  Fresh --> Empty: invalidate(token) after a 401, only if it is still the cached token

  note right of Fresh
    expiresAt = exp claim, or now + expires_in
    when exp is missing or already past.
    refreshAt = expiresAt - min(60 s, lifetime / 2).
    Token text lives in a private field.
  end note
  note right of Fetching
    POST /v1/oidc/token with Basic client credentials.
    Detached from every caller's signal.
    A waiter's own abort rejects only that waiter.
  end note
```

## One call and the 401 replay

```mermaid
flowchart TD
  start([request]) --> ser{body serialises?}
  ser -- no --> rinv[request_invalid<br/>send: outcome not_sent]
  ser -- yes --> get[tokens.get with call timeout and caller signal]
  get -- waiter aborted by timeout --> tmo[timeout]
  get -- waiter aborted by caller --> can[cancelled]
  get -- token --> ex[exchange with Bearer token]
  ex --> s401{401?}
  s401 -- no --> map[2xx: parse and schema<br/>else: map error]
  s401 -- yes --> rep{GET or on allow-list,<br/>and not yet replayed?}
  rep -- yes --> inv[invalidate this token<br/>retried = true] --> get
  rep -- no --> auth[invalidate this token<br/>auth]
```

Send is not on the allow-list, so it is never replayed (ADR 0012).
