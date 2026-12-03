// Lenient response schemas of Track & Trace, typed against the public types (research R8).
// Unknown fields are kept: the raw operations return the answer as received (FR-023, FR-034).
import { z } from 'zod';
import type { DocumentHistory, TrackPage } from '../types/tracking.js';

const channel = z.looseObject({
  channelId: z.number(),
  channelName: z.string(),
  status: z.string(),
  statusComments: z.array(z.looseObject({})).nullish(),
});
const document = z.looseObject({
  documentId: z.string(),
  extDocumentId: z.string().nullish(),
  invoiceNumber: z.string().nullish(),
  channels: z.array(channel),
});

// D-TT-NULL-DOCUMENTS: a search that matches nothing answers `documents: null`.
export const trackPageSchema = z.looseObject({
  documents: z.array(document).nullable().transform((d) => d ?? []),
  lastDocuments: z.boolean(),
}) as z.ZodType<TrackPage>;

// History: only the top level is checked; the nested shape is documented, not enforced.
export const historySchema = z.looseObject({}) as z.ZodType<DocumentHistory>;
