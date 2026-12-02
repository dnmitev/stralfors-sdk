# 0018. API info is the health and lifecycle signal
Status: Accepted   Date: 2026-12-02

Context: The v2 health paths are not routed by the gateway (plain-text 404, drift D-ROUTE-404).
The v1 health path belongs to the retired v1 API.

Decision: No separate health operation. `omni.apiInfo()` (v2) serves as health check: reachable
plus `status` (`active`, `deprecated`, `retired`; unknown values kept).

Consequences: One working signal on the supported API version.

Alternatives: Wrap the v1 health path: disappears with v1.

Links: research R15; drift D-ROUTE-404; contracts/public-api.md; `src/client.ts` (`client.omni.apiInfo`, phase 03); ADR 0029.
