# 0002. Runtime dependencies limited to undici and zod
Status: Accepted   Date: 2026-12-02

Context: An SDK becomes part of other people's dependency trees. Each dependency adds attack
surface and upgrade work for consumers (constitution II).

Decision: The only runtime dependencies are `undici` (HTTP with mutual TLS) and `zod` (response
schemas). Any further runtime dependency needs a written justification in the plan of the feature
that adds it, naming the rejected alternative. Tooling stays in dev dependencies.

Consequences: Small install footprint. Some features (PKCS#12, logging, telemetry) are left to the
application or to later optional packages.

Alternatives: A full HTTP client library: more surface, no gain over undici. No schema library:
hand-written response guards, more code and weaker type equality tests.

Links: constitution II; research R1, R8, R16.
