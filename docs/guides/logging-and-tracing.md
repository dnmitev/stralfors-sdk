# Logging, metrics and tracing

The SDK does not log and has no logging or telemetry dependency
([ADR 0019](../adr/0019-no-logging-event-hook.md)). Instead, `onEvent` receives one event per call.
You forward it to your own logger and metrics. HTTP spans come from the standard OpenTelemetry
undici instrumentation.

## The event

```ts
import type { RequestEvent } from '@dnmitev/stralfors-sdk';

const example: RequestEvent = {
  operation: 'omni.invoices.send', // stable operation name
  method: 'POST',
  status: 201, // HTTP status of the last response, when there was one
  durationMs: 412.7, // the whole call, including a 401 repeat
  retried: false, // true when a 401 was answered with a fresh token and one repeat
  // errorKind: 'timeout',          // set when the call failed
  // attachments: [...]             // send only: digests of the embedded attachments
};
```

Events carry no ids, URLs, headers, tokens, request or response bodies. The one exception to
"safe to log as is" is `attachments` on send events: it holds the attachment **file names** (plus
digests and sizes), and a file name can contain a customer name or number. Drop `attachments`, or
log only the digests and sizes, unless your logs may hold file names. Every other field is safe to
log as it is. The hook is called synchronously once per call, just before the call settles; an exception thrown by the hook
does not change the call's result, but keep it cheap and non-throwing anyway.

## Forwarding to a logger

Any logger with a structured `info` / `warn` works. A pino-style example:

```ts
import { createClient, type Credentials } from '@dnmitev/stralfors-sdk';

declare const credentials: Credentials;
declare const logger: {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
};

const client = createClient({
  environment: 'test',
  credentials,
  onEvent: (e) => {
    const { attachments, ...fields } = e;
    const entry = { ...fields, attachmentCount: attachments?.length };
    if (e.errorKind === undefined) logger.info(entry, 'stralfors call');
    else logger.warn(entry, 'stralfors call failed');
  },
});
```

`attachments` holds file names and digests. Drop them as above, or keep them if your logs may hold
file names; they are useful to tie a send to an archived attachment.

## Metrics

Use these names so dashboards work across services:

| Metric | Type | Attributes |
|---|---|---|
| `stralfors.client.request.duration` | histogram, milliseconds | `operation`, `http.status`, `error.kind`, `retried` |
| `stralfors.client.request.errors` | counter | `operation`, `error.kind` |

Count an error when the event has `errorKind`. Leave `http.status` and `error.kind` out when the
event has no value for them.

### OpenTelemetry

The SDK does not depend on `@opentelemetry/api`. Your application already does; the minimal shapes
below stand in for its `Meter` so the recipe compiles here. In your code, get the meter with
`metrics.getMeter('stralfors-sdk')` from `@opentelemetry/api`.

```ts
import { createClient, type Credentials, type RequestEvent } from '@dnmitev/stralfors-sdk';

type Attributes = Record<string, string | number | boolean>;
declare const credentials: Credentials;
declare const meter: {
  createHistogram(name: string, options: { unit: string; description: string }): { record(value: number, attributes: Attributes): void };
  createCounter(name: string, options: { description: string }): { add(value: number, attributes: Attributes): void };
};

const duration = meter.createHistogram('stralfors.client.request.duration', {
  unit: 'ms',
  description: 'Duration of PostNord Strålfors SDK calls',
});
const errors = meter.createCounter('stralfors.client.request.errors', {
  description: 'Failed PostNord Strålfors SDK calls',
});

function record(e: RequestEvent): void {
  duration.record(e.durationMs, {
    operation: e.operation,
    retried: e.retried,
    ...(e.status === undefined ? {} : { 'http.status': e.status }),
    ...(e.errorKind === undefined ? {} : { 'error.kind': e.errorKind }),
  });
  if (e.errorKind !== undefined) errors.add(1, { operation: e.operation, 'error.kind': e.errorKind });
}

const client = createClient({ environment: 'prod', credentials, onEvent: record });
```

### prom-client

Prometheus names cannot contain dots; use the same names with underscores. As above, the declared
shapes stand in for `prom-client`'s `Histogram` and `Counter`; in your code construct them with
`new Histogram({ name, help, labelNames, buckets })` and `new Counter({ name, help, labelNames })`.

```ts
import { createClient, type Credentials, type RequestEvent } from '@dnmitev/stralfors-sdk';

type Labels = Record<string, string | number>;
declare const credentials: Credentials;
declare const duration: { observe(labels: Labels, value: number): void }; // stralfors_client_request_duration_ms
declare const errors: { inc(labels: Labels): void }; // stralfors_client_request_errors_total

// labelNames: ['operation', 'http_status', 'error_kind', 'retried']; Prometheus wants every label set
function record(e: RequestEvent): void {
  duration.observe(
    {
      operation: e.operation,
      http_status: e.status ?? '',
      error_kind: e.errorKind ?? '',
      retried: String(e.retried),
    },
    e.durationMs,
  );
  if (e.errorKind !== undefined) errors.inc({ operation: e.operation, error_kind: e.errorKind });
}

const client = createClient({ environment: 'prod', credentials, onEvent: record });
```

## Tracing

The SDK sends every request through `undici`, which publishes `diagnostics_channel` events. The
OpenTelemetry undici instrumentation (`@opentelemetry/instrumentation-undici`) turns them into HTTP
client spans with trace context propagation; the SDK adds nothing of its own. Register it in your
application's OpenTelemetry setup:

```ts
// Stand-ins for `UndiciInstrumentation` from '@opentelemetry/instrumentation-undici' and
// `registerInstrumentations` from '@opentelemetry/instrumentation'.
declare class UndiciInstrumentation {
  constructor(config?: { ignoreRequestHook?: (request: { origin: string; path: string }) => boolean });
}
declare function registerInstrumentations(options: { instrumentations: object[] }): void;

registerInstrumentations({ instrumentations: [new UndiciInstrumentation()] });
```

Span attributes then include the request URL. Lookup and send bodies never reach a URL, but a
tracking `history` call puts the document id in the path and a search puts its key in the query
string. If those must not reach your tracing backend, drop or rewrite the URL attributes in your
span processor, or skip the spans with `ignoreRequestHook`.

The token request to the identity endpoint shows up as its own span. The SDK operation name is
not on the span; correlate by time, or wrap calls in your own span named after the operation.
