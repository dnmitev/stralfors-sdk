# 0019. No logging; an event hook instead
Status: Accepted   Date: 2026-12-02

Context: A library must not choose the application's logger. Payloads carry personal data.
Tracing already works at the HTTP layer (constitution II).

Decision: The SDK does not log and has no logging or telemetry dependency. An `onEvent` hook
receives `{ operation, method, status?, durationMs, errorKind?, retried }`, no identity data or
payloads. HTTP spans come from undici's `diagnostics_channel` via the standard OpenTelemetry
undici instrumentation. The guide fixes metric names and gives compiled recipes for OpenTelemetry
and `prom-client`.

Consequences: Applications wire their own logging and metrics in a few lines.

Alternatives: Bundled logger: dependency and leak risk. Own spans and metrics: OpenTelemetry
dependency. Separate `-otel` package or a `diagnostics_channel` publisher: deferred until asked.

Implemented (phase 02): `src/transport/request.ts`. One event per call, after the 401 replay if
any. An exception thrown by the hook is swallowed so it never changes the call's result.

Links: research R16; constitution II; contracts/public-api.md (Observability recipes); commits a3510f6.
