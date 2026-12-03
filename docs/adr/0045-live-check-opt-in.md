# 0045. Live check is opt-in, TEST only, and never sends
Status: Accepted   Date: 2026-12-03

Context: FR-033 asks for a way to try the SDK against the real vendor TEST environment. CI holds no
credentials (constitution I, V; ADR 0021), and a send on PROD is real even with the test flag
(D-OMNI-PROD-TEST-FLAG-REAL).

Decision: `npm run live:check` (`scripts/live-check.ts`) runs only when the maintainer passes a
credentials file by flag or environment variable. Rules:
- The environment is hard-wired to `test`.
- The credentials file and the PEM files must be absolute paths outside the repository; otherwise
  the script exits with code 2 before any call.
- It calls read operations and the validate dry run (throw-away consignment id, ADR 0031) only.
  `send` is never called.
- It prints response shapes, counts and error kinds, never values or ids.
- It never runs in CI.

Consequences: A maintainer can confirm real behaviour without risking a delivery or leaking data
into the repository or logs. SC-001 still needs a human run with credentials; the auditor cannot
run it.

Alternatives: Nightly live smoke test in CI: needs stored credentials (rejected in ADR 0021).
Allow PROD: a send cannot be made safe there. Include a send on TEST: still creates a real document
on the vendor side; the dry run gives the same coverage.

Amendment (2026-12-03): for local use the credentials may also live inside the repository,
as long as git ignores them. `creds.example.json` is a tracked template with placeholders; the
maintainer copies it to `creds.json` (git-ignored) and puts the PEM files in `.local/` (git-ignored).
With no flag or environment variable the script reads `creds.json`. Any credentials or PEM path
inside the repository that `git check-ignore` does not report as ignored stops the script with
code 2, so a committed secret cannot be used by accident. PEM paths resolve relative to the
credentials file. The agreement id (`actionId`) is not a credential: like an application, the
script takes it per call, from `--action-id` or `STRALFORS_LIVE_ACTION_ID`, and uses it for the
channel lists and the validate dry run. Credentials still never go into CI or GitHub secrets.

Links: FR-033, SC-001; constitution I, V; ADR 0021, 0031, 0032; drift
D-OMNI-PROD-TEST-FLAG-REAL; `scripts/live-check.ts`; commit 0e29be1.
