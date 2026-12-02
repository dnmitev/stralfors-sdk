// Lenient response schemas of API Omni, typed against the public types (research R8).
import { z } from 'zod';
import type { ApiInfo, InvoiceDocument, InvoiceTemplate, LetterDocument } from '../types/omni.js';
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

// D-OMNI-EXAMPLE-PLACEHOLDERS: the example's leaves are placeholders that need not match their
// field types, so only the two top-level parts are checked.
const part = z.looseObject({});
export const invoiceDocumentSchema = z.looseObject({ documentHeader: part, invoice: part }) as z.ZodType<InvoiceDocument>;
export const letterDocumentSchema = z.looseObject({ documentHeader: part, letter: part }) as z.ZodType<LetterDocument>;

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
