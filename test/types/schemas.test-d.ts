// T124, FR-031: runtime schemas must be derived from a real shape, not erased with a cast, so their
// output type is computed and checked against the public type. A `z.ZodType<T>` produced by a cast
// has no `shape` / `in`, which is what these tests reject.
import type { z } from 'zod';
import { describe, expectTypeOf, it } from 'vitest';
import type { DocumentHistory, InvoiceDocument, LetterDocument, RulesResponse, SendRequest, TrackPage } from '../../src/index.js';
import type { ExtendedLookupRead, LookupRead } from '../../src/helpers.js';
import { extendedDoneSchema, lookupDoneSchema } from '../../src/schemas/lookup.js';
import { invoiceExampleSchema, letterExampleSchema, rulesSchema } from '../../src/schemas/omni.js';
import { historySchema, trackPageSchema } from '../../src/schemas/tracking.js';

type Done<R> = Extract<R, { state: 'done' }>;

describe('schema output types match the public types (T124, FR-031)', () => {
  it('FR-031: invoice and letter example schemas are object schemas whose output extends the send request', () => {
    expectTypeOf(invoiceExampleSchema).toHaveProperty('shape');
    expectTypeOf(letterExampleSchema).toHaveProperty('shape');
    expectTypeOf<z.output<typeof invoiceExampleSchema>>().toExtend<SendRequest<InvoiceDocument>>();
    expectTypeOf<z.output<typeof letterExampleSchema>>().toExtend<SendRequest<LetterDocument>>();
  });

  it('FR-031: rules schema is an object schema whose output extends RulesResponse', () => {
    expectTypeOf(rulesSchema).toHaveProperty('shape');
    expectTypeOf<z.output<typeof rulesSchema>>().toExtend<RulesResponse>();
  });

  it('FR-031: track page schema is an object schema whose output extends TrackPage', () => {
    expectTypeOf(trackPageSchema).toHaveProperty('shape');
    expectTypeOf<z.output<typeof trackPageSchema>>().toExtend<TrackPage>();
  });

  it('FR-031: lookup done schemas are pipes whose output extends the done variants', () => {
    expectTypeOf(lookupDoneSchema).toHaveProperty('in');
    expectTypeOf(extendedDoneSchema).toHaveProperty('in');
    expectTypeOf<z.output<typeof lookupDoneSchema>>().toExtend<Done<LookupRead>>();
    expectTypeOf<z.output<typeof extendedDoneSchema>>().toExtend<Done<ExtendedLookupRead>>();
  });

  it('FR-031: history schema checks the nested answer: channels, delivery documents and status history', () => {
    expectTypeOf(historySchema).toHaveProperty('shape');
    expectTypeOf<keyof (typeof historySchema)['shape']>().toEqualTypeOf<'status' | 'channels'>();
    type Channel = NonNullable<z.output<typeof historySchema>['channels']>[number];
    type Delivery = NonNullable<Channel['deliveryDocuments']>[number];
    expectTypeOf<Delivery['deliveryDocumentId']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<NonNullable<Delivery['statusHistory']>[number]['dateTime']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<NonNullable<Delivery['statusHistory']>[number]['message']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<z.output<typeof historySchema>>().toExtend<DocumentHistory>();
  });
});
