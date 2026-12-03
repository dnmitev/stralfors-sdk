# Quickstart and Validation: Stralfors SDK Core

**Feature**: [spec.md](./spec.md) | API: [contracts/public-api.md](./contracts/public-api.md) |
Errors: [contracts/errors.md](./contracts/errors.md)

Runnable checks that prove the feature end to end. All values below are synthetic.

## Prerequisites

- Node.js 24 or later, npm, `openssl` on the PATH (test certificates are generated at test time).
- For the opt-in live check only: your own TEST credentials, kept outside the repository.

## 1. Gates (every pull request)

```bash
npm ci
npm run lint
npm run typecheck
npm test                 # unit + local mTLS server tests
npm run test:types       # vitest --typecheck on *.test-d.ts
npm run build            # ESM + CommonJS + declarations
npm run api:check        # API Extractor report matches etc/stralfors-sdk.api.md
npm run pack:check       # npm pack allowlist, publint, @arethetypeswrong/cli
npm run type-coverage    # 100 % public surface, >= 99 % overall
npm run safety           # secret scan + denylist + no vendor spec files tracked
npm run test:property    # fast-check properties
npm run docs:check       # TypeDoc (no undocumented exports) + compile every docs example
npm run test:consumers   # packed tarball in ESM and CJS projects; TS_VERSION=6.0 | 6 | 7
```

Expected: every command exits 0.

## 2. Mutation testing (nightly and before release)

```bash
npm run mutation
```

Expected: score at or above the threshold in the Stryker configuration (80).

## 2b. Contract drift check (nightly, or locally)

```bash
npm run contract-drift   # fetches public vendor specs into specs-vendor/ (gitignored), compares
```

Expected: "no differences", or a list of added, removed or retyped field paths (no values).

## 3. Usage scenarios (covered by tests against the local mTLS server)

| Scenario | Spec | Expected |
|---|---|---|
| Create a client from file paths and from PEM text | FR-001 | both work; wrong passphrase, mismatched key or expired cert throw `config` |
| 100 concurrent reads on a fresh client | SC-006 | exactly one token request |
| 401 on a read, then success | FR-002 | one replay, result returned |
| 401 on send | FR-002, FR-009 | `auth`, `outcome: 'not_sent'`, one request |
| Validate a document with a bad timestamp | FR-008 | `request_invalid` naming `document.documentHeader.timeStamp`, no request |
| Validate a valid document | FR-007 | dry run sent with a generated consignment id; result reports it |
| Validate answer as a JSON string | FR-010 | parsed like an object |
| 400 composite fault | Story 2 #5–#6 | `validation_failed` with rule id, path, criteria; engine text flagged |
| 404 JSON vs 404 plain text | Edge cases | `agreement_not_found` vs `route_not_found` |
| Send twice with the same ids | Story 3 #2 | `accepted`, then `conflict` |
| Abort a send before / after the body left | FR-009, FR-026 | `cancelled` with `not_sent` / `unknown` |
| Lookup read while pending (404) / extended pending (400) | FR-017 | `{ state: 'pending' }`; wait helper polls 10 × 1 s by default |
| Tracking search with no match (`documents: null`) | Story 6 #2 | empty page |
| Import from ESM and from CommonJS in one process | FR-032 | `isStralforsError` recognises errors from both |
| Planted ids in every error kind | SC-004 | absent from message, spread, JSON and inspect output |

## 4. Minimal use (README example)

```ts
import { createClient, isStralforsError } from '@dnmitev/stralfors-sdk';

const client = createClient({
  environment: 'test',
  credentials: {
    clientId: 'example-client-id',
    clientSecret: 'example-secret',
    cert: { path: '/path/to/client.pem' },
    key: { path: '/path/to/client.key' },
    passphrase: 'example-passphrase',
  },
});

const info = await client.omni.apiInfo();          // { status: 'active', ... }
try {
  await client.omni.invoices.validate(request);   // request: SendRequest<InvoiceDocument>
} catch (e) {
  if (isStralforsError(e) && e.kind === 'validation_failed') console.log(e.violations);
}
```

## 5. Opt-in live check (maintainer, TEST only)

```bash
cp creds.example.json creds.json   # fill in; put the PEM files in .local/
npm run live:check
npm run live:check -- --action-id <agreement-uuid>   # agreement channels + validate dry run
```

`creds.json` and `.local/` are git-ignored; the script refuses any credentials or PEM path inside
the repository that git does not ignore. A file elsewhere works too:
`npm run live:check -- --credentials /path/to/credentials.json`.

Expected: prints response shapes, counts and error kinds per read and dry-run operation; never
payloads or identifiers. Not run in CI.
