// Lenient response schemas of API Omni, typed against the public types (research R8).
import { z } from 'zod';
import type { ApiInfo, InvoiceDocument, InvoiceTemplate, LetterDocument, SendRequest } from '../types/omni.js';
import type { RulesResponse } from '../types/rules.js';

export const apiInfoSchema: z.ZodType<ApiInfo> = z.looseObject({
  name: z.string().optional(),
  version: z.string().optional(),
  status: z.string().optional(),
});

export const channelsSchema: z.ZodType<string[]> = z.array(z.string());

export const templatesSchema: z.ZodType<InvoiceTemplate[]> = z.array(
  z.looseObject({ standardId: z.number().optional(), type: z.looseObject({ name: z.string().optional() }).optional() }),
);

// D-OMNI-EXAMPLE-PLACEHOLDERS: the example answer is a full send request whose ids and leaves are
// placeholders that need not match their field types, so only `document` and its two top-level
// parts are checked; `actionId` and `consignmentId` pass through as received.
const part = z.looseObject({});
const example = (body: 'invoice' | 'letter') => z.looseObject({ document: z.looseObject({ documentHeader: part, [body]: part }) });
export const invoiceExampleSchema = example('invoice') as unknown as z.ZodType<SendRequest<InvoiceDocument>>;
export const letterExampleSchema = example('letter') as unknown as z.ZodType<SendRequest<LetterDocument>>;

/** Validate answer; empty on some answers. `isTest` is read strictly by validate (FR-006). */
export const validateAnswerSchema = z
  .looseObject({ guid: z.string().optional(), isTest: z.unknown().optional(), document: z.looseObject({}).optional() })
  .optional();

// Rules answer: only the rule list is checked; parseRules reads the nodes defensively.
// id, parameter, dependencies and rules may be null; parseRules tolerates them.
const ruleNode = { id: z.string().nullable(), parameter: z.string().nullable() };
export const rulesSchema = z.looseObject({
  rules: z.array(z.looseObject({ ...ruleNode, dependencies: z.array(z.looseObject(ruleNode)).nullish() })).nullish(),
}) as z.ZodType<RulesResponse>;
