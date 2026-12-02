# 0014. Test against a local mTLS server with throwaway certificates
Status: Accepted   Date: 2026-12-02

Context: CI must not call vendor environments (constitution V). Mutual TLS behaviour still needs
real handshakes. Committed certificates trigger secret scanners and expire.

Decision: Tests start an in-process `node:https` server with `requestCert: true`. A throwaway
PKI is generated at test start with the `openssl` CLI into a temp directory: CA, server, client
with encrypted key, foreign client, self-signed server. All fixtures are synthetic.

Consequences: Real TLS paths are tested offline. CI needs `openssl` on the path.

Alternatives: Committed test certificates: scanner noise and expiry. `node-forge`: extra dev
dependency.

Links: research R11; constitution I, V.
