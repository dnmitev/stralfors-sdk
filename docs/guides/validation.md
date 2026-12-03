# Validation

Three layers check a document, from cheapest to authoritative:

1. **Automatic checks** run inside `validate` and `send` before any request.
2. **The rule-tree helper** (`localCheck`) checks a document offline against the rules the API
   publishes for a channel.
3. **The dry run** (`validate`) asks the server. Only a `validate` that resolves proves the
   document passes.

All values below are synthetic.

## Automatic checks

`validate` and `send` refuse, without any network call, a request where
([ADR 0030](../adr/0030-automatic-request-checks.md)):

- `actionId` is not a UUID,
- `consignmentId` is not 10 to 50 characters,
- the document has no `documentHeader` or no body (`invoice` or `letter`),
- `documentHeader.timeStamp` is present but not `YYYY-MM-DDTHH:mm:ssZ` (no milliseconds, no
  offset; `Date.toISOString()` output is refused by the API, see
  [D-OMNI-TIMESTAMP](../drift.md#d-omni-timestamp)),
- a date field is not `YYYY-MM-DD`.

All failures come back at once as one `request_invalid` error whose `fields` lists the paths, never
the values. Use `formatTimestamp` for the header timestamp:

```ts
import { formatTimestamp } from '@dnmitev/stralfors-sdk/helpers';

const timeStamp = formatTimestamp(new Date()); // for example '2026-01-15T09:30:00Z'
```

## Rule trees

`rules()` returns the API's rule tree for one channel as received. Rules depend on your contract:
cache them per environment, agreement, channel and template, never share them across clients
([D-RULES-CONTRACT-SPECIFIC](../drift.md#d-rules-contract-specific)). `templateStandardId`
(invoices) or `layoutStandardId` (letters) defaults to `0`, because without a template the API leaves out template-dependent rules such as
the mandatory PDF attachment ([D-RULES-TEMPLATE-HIDDEN](../drift.md#d-rules-template-hidden)).

A channel list inside a rules answer (such as `ValidChannels`) is **not** your agreement's channel
list. Read that with `channels({ actionId })`.

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';
import { hintsFor, parseRules } from '@dnmitev/stralfors-sdk/helpers';

declare const client: StralforsClient;

const tree = await client.omni.invoices.rules({ channel: 'Kivra', templateStandardId: 0 });
const rules = parseRules(tree); // flat list, children after their parent; never throws

for (const rule of rules) {
  // readable hints per rule, for forms and error messages
  console.log(rule.jsonPath, hintsFor(rule));
}
```

Each parsed rule carries its vendor `parameter` (PascalCase, `[]` marks a list) and the matching
camelCase `jsonPath` used in request bodies, for example `Document.Invoice.PaymentMeans[].PaymentId`
and `document.invoice.paymentMeans[].paymentId`. Criteria are classified into known kinds; text the
parser does not recognise becomes `{ kind: 'unknown' }` with the raw text kept.

## Offline check with `localCheck`

`localCheck(document, rules, today?)` returns the violations it is **certain** of. It never throws
and never calls the network.

```ts
import type { InvoiceDocument } from '@dnmitev/stralfors-sdk';
import { localCheck, type Rule } from '@dnmitev/stralfors-sdk/helpers';

declare const document: InvoiceDocument;
declare const rules: Rule[];

const findings = localCheck(document, rules); // pass the document, not the send request
for (const f of findings) console.log(f.path, f.ruleId, f.message);
```

### Paths

A finding's `path` is the rule's JSON path with concrete indices, starting at `document.`:
`document.invoice.paymentMeans[1].paymentId`. A server `Violation.path` (from a
`validation_failed` error) has no `document.` prefix. Strip the prefix to compare them:

```ts
import type { Violation } from '@dnmitev/stralfors-sdk';

const sameField = (findingPath: string, v: Violation): boolean =>
  findingPath.replace(/^document\./, '').toLowerCase() === v.path.toLowerCase();
```

### Certainty policy

A false rejection is worse than a missed rule, so the check stays silent whenever it is not sure
and leaves the case to the dry run ([ADR 0033](../adr/0033-local-check-certainty-policy.md)):

- Unknown criterion kinds give a hint, never a finding. The list mark is never enforced.
- Presence checks (required, cannot-be-combined-with, walking the path) match own keys in any
  letter case; value checks read the exact key only.
- Child rules of a dependency apply only when the parent value is present. Children named by an
  AnyRequired parent are exempt from their own required check.
- An empty string counts as absent for every kind except required.
- Allowed-value lists compare without regard to case; numeric bounds compare as exact decimals.
- Date-not-in-past allows one day of margin for the server's time zone; pass `today` to pin it.
- Patterns written for the server's regex dialect are checked only when they compile in JavaScript,
  behave the same, are not prone to catastrophic backtracking and are at most 500 characters; the
  check runs under a time limit. Values over 500 characters and non-strings get no pattern check.
- At most 200 findings, sorted by path.

No findings therefore does not mean the server will accept the document.

## Dry run

`validate` is the only side-effect-free check, in TEST and in PROD
([ADR 0031](../adr/0031-validate-throw-away-consignment-id.md)):

- It always calls the dry-run route; no option turns this off.
- It replaces your consignment id with a fresh throw-away UUID, because the API reserves every
  consignment id it receives, dry runs included
  ([D-OMNI-DRYRUN-RESERVES-ID](../drift.md#d-omni-dryrun-reserves-id)). The id it used is returned
  as `consignmentIdUsed`; your request object is not changed, so you can pass the same object to
  `send` afterwards.
- On PROD the answer must say it was a dry run; otherwise the call throws `not_dry_run`.

```ts
import { isStralforsError, type InvoiceDocument, type SendRequest, type StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;
declare const request: SendRequest<InvoiceDocument>;

try {
  const result = await client.omni.invoices.validate(request);
  console.log(result.ok, result.consignmentIdUsed);
} catch (e) {
  if (isStralforsError(e) && e.kind === 'validation_failed') {
    for (const v of e.violations) {
      // serverFault: the vendor's rule engine failed on this rule; the rule may not be broken
      console.log(v.ruleId, v.path, v.criteria, v.serverFault === true);
    }
  } else if (isStralforsError(e) && e.kind === 'request_invalid') {
    console.log(e.fields); // automatic checks, no request was made
  } else throw e;
}
```

The server reports faults in layers: header faults first, body, template and attachment faults on
a later call once the header is fixed ([D-OMNI-LAYERED-FAULTS](../drift.md#d-omni-layered-faults)).
Run `localCheck` first to catch more in one round, and repeat `validate` until it resolves.
