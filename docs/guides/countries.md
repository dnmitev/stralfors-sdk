# Sweden and Norway

The same API serves both countries, but each country has its own client and agreements. Plan for
these points. All values below are synthetic.

## One client per country

Create one client per country (credentials, agreements and rules differ). Agreement ids are passed
per call. The SDK never infers the country from a token.

## Channels depend on the agreement

The client-wide channel list, and the channels in a rules answer, are wider than what one agreement
may use ([D-OMNI-CHANNELS-SCOPE](../drift.md#d-omni-channels-scope)). A channel the agreement does
not allow is refused by the dry run. The first entry of `channelPriority` must be the agreement's
default channel ([D-OMNI-AGREEMENT-DEFAULT-CHANNEL](../drift.md#d-omni-agreement-default-channel)).

```ts
import type { StralforsClient } from '@dnmitev/stralfors-sdk';

declare const client: StralforsClient;

const { channels, scope } = await client.omni.invoices.channels({ actionId: '00000000-0000-4000-8000-000000000001' });
console.log(scope, channels); // scope 'agreement': what this agreement may use
```

Paper differs by country: Swedish paper is `eBrevWeMail` with `color`, `duplex` and `postalClass`
(`POSTAL_CLASSES`); Norwegian paper is `WeMailNO` with `color` only, under the metadata key
`weMailNO`. A fallback copied from one country's template carries fields the other does not define.

## The API does not check values against the country

Identifier schemes, currency, postal code width and country code of one country pass on the other
country's agreement ([D-OMNI-NO-COUNTRY-VALUE-CHECK](../drift.md#d-omni-no-country-value-check)).
A wrong-country document validates and is only wrong in the real world, so build the values per
country yourself and check them in your own tests.

## Number formats

- **Digits only.** Postal codes (`postalZone`), organisation numbers in company ids and account
  numbers must be digits only: `01 50`, `123 45` and hyphenated numbers are refused. `digitsOnly`
  does the stripping.
- **Accounts.** The account value is digits only even when the scheme id says `IBAN`, so an IBAN
  with letters is refused ([D-RULES-ACCOUNT-IBAN-DIGITS](../drift.md#d-rules-account-iban-digits)).
- **Payment reference.** `paymentId` takes any text and is never format-checked, so a wrong OCR or
  KID number is accepted. Check it before sending.
- **Credit notes.** On channels where the due date is optional for credit notes, the condition cannot
  match today, so send a due date ([D-RULES-CREDITNOTE-DUE-DATE](../drift.md#d-rules-creditnote-due-date)).
