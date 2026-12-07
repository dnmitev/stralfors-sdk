// API Omni operations, one module for invoices and letters (FR-005, FR-009, FR-011, research R14).
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { CallOptions } from '../config.js';
import { ENDPOINTS, OMNI_CHANNELS, type OmniChannelName } from '../constants.js';
import type { ResolvedOptions } from '../config.js';
import { StralforsError, isStralforsError } from '../errors/error.js';
import { channelsSchema, rulesSchema, validateAnswerSchema } from '../schemas/omni.js';
import type { Transport } from '../transport/request.js';
import type { ChannelList, DocumentHeader, DocumentType, SendReceipt, SendRequest, ValidateResult } from '../types/omni.js';
import type { RulesResponse } from '../types/rules.js';
import { attachmentDigests } from './attachments.js';
import { checkSendRequest } from './checks.js';

/** Query key of the standard template id: invoices take `templateStandardId`, letters `layoutStandardId`. */
export type StandardIdKey = 'templateStandardId' | 'layoutStandardId';

/** Operations of one document type; `templates` reads layouts for letters, which take `layoutStandardId`. */
export interface OmniDocumentApi<D, T, K extends StandardIdKey = 'templateStandardId'> {
  /** client-wide catalogue without `actionId`, the agreement's channels with it (D-OMNI-CHANNELS-SCOPE) */
  channels(q?: { actionId?: string }, opts?: CallOptions): Promise<ChannelList>;
  /** invoice templates, or letter layouts */
  templates(opts?: CallOptions): Promise<T[]>;
  /**
   * Rule tree for one channel, returned as received; the standard id (`templateStandardId` for
   * invoices, `layoutStandardId` for letters) defaults to 0 (FR-016,
   * D-RULES-TEMPLATE-HIDDEN). Rules depend on the caller's contract: cache them per environment,
   * agreement, channel and template (D-RULES-CONTRACT-SPECIFIC). A channel list inside a rules
   * answer (such as `ValidChannels`) is not the agreement's channel list; read that from
   * `channels({ actionId })`.
   */
  rules(q: { channel: string; emailTemplateStandardId?: number; required?: boolean } & { [P in K]?: number }, opts?: CallOptions): Promise<RulesResponse>;
  /**
   * Example send request: `actionId`, `consignmentId` and `document`. Its ids and values are
   * placeholders, a shape reference only; fill in real values before `validate` or `send`, never
   * send it as-is (D-OMNI-EXAMPLE-PLACEHOLDERS).
   */
  example(q: { channels: string | string[]; defaultChannel?: string } & { [P in K]?: number }, opts?: CallOptions): Promise<SendRequest<D>>;
  /** server dry run with a throw-away consignment id; never sends (FR-006, FR-007) */
  validate(req: SendRequest<D>, opts?: CallOptions): Promise<ValidateResult>;
  /**
   * Sends once, never repeated (FR-009). `test: true` sends to the API's test path; on PROD that is
   * still a real send (D-OMNI-PROD-TEST-FLAG-REAL). Errors carry `outcome` and `attachments`.
   */
  send(req: SendRequest<D>, opts?: CallOptions & { test?: boolean }): Promise<SendReceipt>;
}

// D-OMNI-CHANNEL-CASING: names compare exactly; a miscased known name is unknown.
const isKnown = (name: string): name is OmniChannelName => (OMNI_CHANNELS as readonly string[]).includes(name);

/** `path` plus the defined query parameters; an array value is appended once per item, an empty one is omitted. */
export const withQuery = (path: string, q: Record<string, string | number | readonly string[] | undefined>): string => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) for (const x of v === undefined ? [] : [v].flat()) params.append(k, String(x));
  const qs = params.toString();
  return qs === '' ? path : `${path}?${qs}`;
};

export function omniDocuments<D, T, Ty extends DocumentType>(
  request: Transport['request'],
  type: Ty,
  { environment, maxRequestBytes }: Pick<ResolvedOptions, 'environment' | 'maxRequestBytes'>,
  schemas: { example: z.ZodType<SendRequest<D>>; templates: z.ZodType<T[]> },
): OmniDocumentApi<D, T, Ty extends 'letters' ? 'layoutStandardId' : 'templateStandardId'> {
  const paths = ENDPOINTS.omni[type];
  // the public contract names the standard id per type; letters never get `templateStandardId`
  const key: StandardIdKey = type === 'letters' ? 'layoutStandardId' : 'templateStandardId';
  const standardId = (q: object): number | undefined => (q as Partial<Record<StandardIdKey, number>>)[key];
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
    rules: (q, opts) =>
      request(
        {
          operation: op('rules'),
          method: 'GET',
          path: withQuery(paths.rules, {
            channel: q.channel,
            [key]: standardId(q) ?? 0,
            emailTemplateStandardId: q.emailTemplateStandardId,
            required: q.required === undefined ? undefined : String(q.required),
          }),
          schema: rulesSchema,
        },
        opts,
      ),
    example: (q, opts) =>
      request(
        {
          operation: op('example'),
          method: 'GET',
          path: withQuery(paths.example, { channels: [q.channels].flat().join(','), defaultChannel: q.defaultChannel, [key]: standardId(q) }),
          schema: schemas.example,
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
          maxRequestBytes,
        },
        opts,
      );
      const isTest = typeof answer?.isTest === 'boolean' ? answer.isTest : undefined;
      if (environment === 'prod' && isTest !== true) throw new StralforsError('not_dry_run', { operation });
      return { ok: true, consignmentIdUsed, guid: answer?.guid, isTest, document: answer?.document };
    },
    async send(req, opts = {}) {
      const operation = op('send');
      const attachments = attachmentDigests(req);
      try {
        // a string 'true' must not fall through to a real send
        if (opts.test !== undefined && typeof opts.test !== 'boolean') throw new StralforsError('config', { operation, field: 'test' });
        checkSendRequest(type, req, operation);
        const { actionId, consignmentId, document } = req;
        // the API answers 201 without an id; the transport accepts only 201 (D-OMNI-SEND-NO-ID)
        await request(
          { operation, method: 'POST', path: paths.send.replace('{test}', String(opts.test === true)), body: { actionId, consignmentId, document }, actionId, maxRequestBytes, attachments },
          opts,
        );
        const externalDocId = (document as { documentHeader?: DocumentHeader }).documentHeader?.sTT?.externalDocId;
        return { status: 'accepted', consignmentId, ...(externalDocId === undefined ? {} : { externalDocId }), attachments };
      } catch (e) {
        // local checks set no outcome: they fail before anything is sent
        throw isStralforsError(e) ? Object.assign(e, { outcome: e.outcome ?? 'not_sent', attachments }) : e;
      }
    },
  };
}
