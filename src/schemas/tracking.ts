// Lenient response schemas of Track & Trace, typed against the public types (research R8).
// Unknown fields are kept: the raw operations return the answer as received (FR-023, FR-034).
import { z } from 'zod';

const channel = z.looseObject({
  channelId: z.number(),
  channelName: z.string(),
  status: z.string(),
  statusComments: z.array(z.looseObject({})).nullable().exactOptional(),
  deliveryTime: z.string().nullable().exactOptional(),
  pages: z.number().exactOptional(),
});
const document = z.looseObject({
  documentId: z.string(),
  extDocumentId: z.string().nullable().exactOptional(),
  invoiceNumber: z.string().nullable().exactOptional(),
  lastChange: z.string().nullable().exactOptional(),
  fileId: z.number().exactOptional(),
  documentKeyId: z.number().exactOptional(),
  channels: z.array(channel),
});

// D-TT-NULL-DOCUMENTS: a search that matches nothing answers `documents: null`.
export const trackPageSchema = z.looseObject({
  documents: z.array(document).nullable().transform((d) => d ?? []),
  lastDocuments: z.boolean(),
});

// History: channels, delivery documents and status history are shape-checked, all fields optional
// and unknown fields kept (FR-031).
const statusEntry = z.looseObject({ dateTime: z.string().exactOptional(), message: z.string().exactOptional() });
const delivery = z.looseObject({ deliveryDocumentId: z.string().exactOptional(), statusHistory: z.array(statusEntry).exactOptional() });
export const historySchema = z.looseObject({
  status: z.string().exactOptional(),
  channels: z
    .array(z.looseObject({ channelId: z.number().exactOptional(), channelName: z.string().exactOptional(), status: z.string().exactOptional(), deliveryDocuments: z.array(delivery).exactOptional() }))
    .exactOptional(),
});
