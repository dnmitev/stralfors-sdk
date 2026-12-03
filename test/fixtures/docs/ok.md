# Fixture: every ts block compiles (SC-011)

Synthetic values only.

```ts
import { createClient, isStralforsError } from '@dnmitev/stralfors-sdk';

const client = createClient({
  environment: 'test',
  credentials: { clientId: 'client-id', clientSecret: 'client-secret', cert: { path: 'client.pem' }, key: { path: 'client.key' } },
});
try {
  const info = await client.omni.apiInfo();
  console.log(info);
} catch (e) {
  if (isStralforsError(e)) console.log(e.kind, e.retryable);
}
```

Each block compiles on its own, so this one may reuse the name `client`.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { formatTimestamp } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;
const scopes: string[] = await client.scopes();
const stamp: string = formatTimestamp(new Date());
console.log(scopes, stamp);
```

Blocks in other languages are not compiled.

```sh
npm install @dnmitev/stralfors-sdk && this is not TypeScript {
```
