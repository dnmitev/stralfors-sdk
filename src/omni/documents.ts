// API Omni read operations, one module for invoices and letters (FR-005, FR-011, research R14).
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { CallOptions } from '../config.js';
import { ENDPOINTS, OMNI_CHANNELS, type OmniChannelName } from '../constants.js';
import { StralforsError } from '../errors/error.js';
import { channelsSchema, validateAnswerSchema } from '../schemas/omni.js';
import type { Transport } from '../transport/request.js';
import type { ChannelList, DocumentType, SendRequest, ValidateResult } from '../types/omni.js';
import { checkSendRequest } from './checks.js';

/** Operations of one document type; `templates` reads layouts for letters. */
export interface OmniDocumentApi<D, T> {
  /** client-wide catalogue without `actionId`, the agreement's channels with it (D-OMNI-CHANNELS-SCOPE) */
  channels(q?: { actionId?: string }, opts?: CallOptions): Promise<ChannelList>;
  templates(opts?: CallOptions): Promise<T[]>;
  /** example document; its values are placeholders, a shape reference only (D-OMNI-EXAMPLE-PLACEHOLDERS) */
  example(q: { channels: string | string[]; defaultChannel?: string; templateStandardId?: number }, opts?: CallOptions): Promise<D>;
  /** server dry run with a throw-away consignment id; never sends (FR-006, FR-007) */
  validate(req: SendRequest<D>, opts?: CallOptions): Promise<ValidateResult>;
}

// D-OMNI-CHANNEL-CASING: names compare exactly; a miscased known name is unknown.
const isKnown = (name: string): name is OmniChannelName => (OMNI_CHANNELS as readonly string[]).includes(name);

/** `path` plus the defined query parameters. */
const withQuery = (path: string, q: Record<string, string | number | undefined>): string => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) params.set(k, String(v));
  const qs = params.toString();
  return qs === '' ? path : `${path}?${qs}`;
};

export function omniDocuments<D, T>(
  request: Transport['request'],
  type: DocumentType,
  environment: 'test' | 'prod',
  schemas: { document: z.ZodType<D>; templates: z.ZodType<T[]> },
): OmniDocumentApi<D, T> {
  const paths = ENDPOINTS.omni[type];
  const op = (name: string) => `omni.${type}.${name}`;
  return {
    async channels(q = {}, opts) {
      const { actionId } = q;
      const names = await request(
        { operation: op('channels'), method: 'GET', path: withQuery(paths.channels, { actionId }), schema: channelsSchema, ...(actionId === undefined ? {} : { actionId }) },
        opts,
      );
      return { scope: actionId === undefined ? 'client' : 'agreement', channels: names.filter(isKnown), unknown: names.filter((n) => !isKnown(n)) };
    },
    templates: (opts) =>
      request({ operation: op('templates'), method: 'GET', path: 'templates' in paths ? paths.templates : paths.layouts, schema: schemas.templates }, opts),
    example: (q, opts) =>
      request(
        {
          operation: op('example'),
          method: 'GET',
          path: withQuery(paths.example, { channels: [q.channels].flat().join(','), defaultChannel: q.defaultChannel, templateStandardId: q.templateStandardId }),
          schema: schemas.document,
        },
        opts,
      ),
    async validate(req, opts) {
      const operation = op('validate');
      checkSendRequest(type, req, operation);
      // D-OMNI-DRYRUN-RESERVES-ID: a dry run reserves its consignment id, so never the caller's.
      const consignmentIdUsed = randomUUID();
      const answer = await request(
        {
          operation,
          method: 'PUT',
          path: `${paths.validate}?test=true`,
          body: { actionId: req.actionId, consignmentId: consignmentIdUsed, document: req.document },
          schema: validateAnswerSchema,
          actionId: req.actionId,
        },
        opts,
      );
      const isTest = typeof answer?.isTest === 'boolean' ? answer.isTest : undefined;
      if (environment === 'prod' && isTest !== true) throw new StralforsError('not_dry_run', { operation });
      return { ok: true, consignmentIdUsed, guid: answer?.guid, isTest, document: answer?.document };
    },
  };
}
