# Drift record

Known differences between the vendor documentation and the API's observed behaviour, written as
generic facts (FR-040, ADR 0016). Code and tests cite each entry by its id.

Each entry has a `check:` field:

- `automatic`: a local check the SDK runs before sending;
- `rule-tree`: enforced only through the optional rule-tree helper;
- `mapping`: handled when the SDK maps a response or an error;
- `none`: the SDK simply does the right thing; nothing to check.

## D-TOKEN-BASIC

- documented: OAuth 2.0 client credentials at `/v1/oidc/token`.
- observed: the token endpoint authenticates the client with HTTP Basic (`client_id:client_secret`)
  and refuses bad credentials with 400, 401 or 403.
- SDK handling: sends HTTP Basic; every refusal from the token endpoint is `auth` with its status.
- tests: test/unit/token.test.ts
- check: none

## D-TOKEN-GRANT-IGNORED

- documented: the client requests a grant type and the scopes it needs.
- observed: the token always carries the full scope set configured for the client; a requested
  scope is ignored.
- SDK handling: sends the standard `grant_type=client_credentials` form body and requests no scope.
  A narrower client must be issued by the vendor.
- tests: test/unit/token.test.ts
- check: none

## D-TOKEN-SCOPES

- documented: the access token is opaque; OAuth 2.0 defines `scope` as a space-separated string.
- observed: the access token is a JWT whose `scope` claim is an array of strings.
- SDK handling: reads `scope` as an array or a space-separated string; an opaque token yields no
  scopes and its expiry comes from `expires_in`. Signatures are never checked.
- tests: test/unit/token.test.ts
- check: mapping

## D-TLS-RESET

- documented: a rejected client certificate fails the TLS handshake.
- observed: under TLS 1.3 the client side of the handshake completes before the server checks the
  client certificate; the rejection arrives as a connection reset. An ordinary keep-alive race
  produces the same reset.
- SDK handling: a reset is `tls` until the client has received one HTTP response, then `upstream`
  (retryable). Real TLS and certificate errors are always `tls`.
- tests: test/integration/transport.test.ts
- check: mapping

## D-ROUTE-404

- documented: 404 means the resource was not found.
- observed: paths the gateway does not route answer 404 with a short plain-text body; the API's own
  404 (unknown agreement) has a JSON body.
- SDK handling: 404 with a non-JSON body is `route_not_found`; with a JSON body
  `agreement_not_found`.
- tests: test/unit/errors.map.test.ts
- check: mapping

## D-OMNI-FAULT-PARAMS

- documented: a composite fault lists faults with a fault code and string parameter values.
- observed: fault codes are empty; each reason is a `{ param, value }` pair where `param` is
  `#<ruleId>[:<tag>]:<path>` and `value` holds the rule's criteria joined by ` | `. When the
  vendor's rule engine fails, the value carries an `Unexpected error occurred ...` text that may
  embed identifiers.
- SDK handling: `validation_failed` with `violations` (`ruleId`, `tag`, `path`, `criteria`); engine
  exception text is removed from `criteria` and the violation is flagged `serverFault`. Raw faults
  stay readable but non-enumerable.
- tests: test/unit/errors.map.test.ts, test/unit/errors.canary.test.ts
- check: mapping

## D-OMNI-PROBLEM-DETAILS

- documented: 400 answers carry the vendor's error object.
- observed: a body the API cannot bind answers 400 `application/problem+json` with an `errors`
  map keyed by JSON path with a `$.` prefix, plus a generic `dto` key when the whole body failed to
  bind.
- SDK handling: `bad_request` with `fields` (prefix stripped, `dto` dropped when another field is
  named) and the `traceId`; the raw `errors` map is non-enumerable.
- tests: test/unit/errors.map.test.ts
- check: mapping

## D-OMNI-DOUBLE-ENCODED

- documented: some 200 bodies are objects.
- observed: some 200 bodies (validate, example document) arrive as a JSON string that encodes the
  object.
- SDK handling: a JSON string body that encodes an object or array is parsed again before the
  response schema runs (FR-010).
- tests: test/integration/transport.test.ts
- check: mapping
