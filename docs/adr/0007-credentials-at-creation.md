# 0007. Load and validate credentials at client creation
Status: Accepted   Date: 2026-12-02

Context: Consumers keep certificates in files or in secret managers. A bad key or expired
certificate should fail at startup, not at the first request. Certificates must be replaceable
without a restart (FR-004). The SDK reads no environment variables implicitly.

Decision: `cert` and `key` accept `{ path }`, PEM text or bytes. Paths are read once at
creation. Material is validated with `node:crypto` (key parses, certificate parses, key matches,
expiry read); any failure is kind `config`. `setCredentials()` validates new material, builds a
new agent, swaps it atomically and closes the old one after in-flight calls finish.

Consequences: Early, typed failures. No PKCS#12 yet; it can be added without a breaking change.

Alternatives: Environment-variable loader: rejected in clarification. Lazy loading on first call:
late failures.

Links: research R3; FR-004; constitution Security; ADR 0005; ADR 0029 (swap mechanism in `src/client.ts`).
