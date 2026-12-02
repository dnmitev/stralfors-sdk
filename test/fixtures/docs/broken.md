# Fixture: one ts block does not compile (SC-011)

Synthetic values only. The first block compiles.

```ts
import { ERROR_KINDS } from '@dnmitev/stralfors-sdk';

console.log(ERROR_KINDS.length);
```

The next block calls an operation the client does not have.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
await client.omni.invoices.sendNow({});
```
