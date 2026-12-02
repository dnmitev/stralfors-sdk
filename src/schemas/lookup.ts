// Lenient response schemas of Channel Lookup, typed against the public types (research R8).
import { z } from 'zod';
import { UUID } from '../omni/checks.js';
import type { ExtendedLookupRead, LookupRead, LookupStarted } from '../types/lookup.js';

type Done<R> = Extract<R, { state: 'done' }>;

export const startedSchema: z.ZodType<LookupStarted> = z.looseObject({ correlationId: z.string().regex(UUID) });

export const lookupDoneSchema = z
  .looseObject({
    customerId: z.string().nullish(),
    results: z.array(z.looseObject({ channel: z.string(), matchedCandidates: z.array(z.string()), error: z.string().nullish().transform((e) => e ?? null) })),
  })
  .transform((v) => ({ ...v, state: 'done' as const })) as z.ZodType<Done<LookupRead>>;

export const extendedDoneSchema = z
  .looseObject({
    candidates: z.array(z.looseObject({ referenceId: z.string(), availableInChannels: z.array(z.string()), notAvailableInChannels: z.array(z.string()) })),
    channelErrors: z.array(z.looseObject({ channel: z.string(), error: z.string() })),
  })
  .transform((v) => ({ ...v, state: 'done' as const })) as z.ZodType<Done<ExtendedLookupRead>>;
