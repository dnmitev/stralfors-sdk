// Letters take `layoutStandardId`, invoices `templateStandardId` (FR-016, FR-031, D-RULES-TEMPLATE-HIDDEN).
import { describe, expectTypeOf, it } from 'vitest';
import type { InvoiceDocument, LetterDocument, SendRequest, StralforsClient } from '../../src/index.js';

declare const client: StralforsClient;

describe('standard id option per document type', () => {
  it('FR-031, D-RULES-TEMPLATE-HIDDEN: letters rules and example accept layoutStandardId, reject templateStandardId', () => {
    expectTypeOf(client.omni.letters.rules({ channel: 'Kivra', layoutStandardId: 2 })).not.toBeAny();
    expectTypeOf(client.omni.letters.example({ channels: 'Print', layoutStandardId: 2 })).not.toBeAny();
    // @ts-expect-error letters have layouts, not templates
    expectTypeOf(client.omni.letters.rules({ channel: 'Kivra', templateStandardId: 2 })).not.toBeAny();
    // @ts-expect-error letters have layouts, not templates
    expectTypeOf(client.omni.letters.example({ channels: 'Print', templateStandardId: 2 })).not.toBeAny();
  });

  it('FR-031: invoices rules and example accept templateStandardId, reject layoutStandardId', () => {
    expectTypeOf(client.omni.invoices.rules({ channel: 'Kivra', templateStandardId: 2 })).not.toBeAny();
    expectTypeOf(client.omni.invoices.example({ channels: 'Print', templateStandardId: 2 })).not.toBeAny();
    // @ts-expect-error invoices have templates, not layouts
    expectTypeOf(client.omni.invoices.rules({ channel: 'Kivra', layoutStandardId: 2 })).not.toBeAny();
    // @ts-expect-error invoices have templates, not layouts
    expectTypeOf(client.omni.invoices.example({ channels: 'Print', layoutStandardId: 2 })).not.toBeAny();
  });

  it('FR-005: example resolves to the full send request of its document type', () => {
    expectTypeOf(client.omni.invoices.example).returns.toEqualTypeOf<Promise<SendRequest<InvoiceDocument>>>();
    expectTypeOf(client.omni.letters.example).returns.toEqualTypeOf<Promise<SendRequest<LetterDocument>>>();
  });
});
