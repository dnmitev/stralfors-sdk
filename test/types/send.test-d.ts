import { describe, expectTypeOf, it } from 'vitest';
import {
  isStralforsError,
  type AttachmentDigest,
  type CallOptions,
  type InvoiceDocument,
  type LetterDocument,
  type SendReceipt,
  type SendRequest,
  type StralforsClient,
} from '../../src/index.js';

declare const client: StralforsClient;
declare const caught: unknown;

describe('send types', () => {
  it('FR-031: SendReceipt and AttachmentDigest are exported, not any', () => {
    expectTypeOf<SendReceipt>().not.toBeAny();
    expectTypeOf<AttachmentDigest>().not.toBeAny();
    expectTypeOf(client.omni.invoices.send).not.toBeAny();
    expectTypeOf(client.omni.letters.send).not.toBeAny();
  });

  it('FR-009: send resolves to SendReceipt', () => {
    expectTypeOf(client.omni.invoices.send).returns.resolves.toEqualTypeOf<SendReceipt>();
    expectTypeOf(client.omni.letters.send).returns.resolves.toEqualTypeOf<SendReceipt>();
  });

  it('FR-009: SendReceipt is accepted status, consignmentId, optional externalDocId and attachment digests', () => {
    expectTypeOf<SendReceipt['status']>().toEqualTypeOf<'accepted'>();
    expectTypeOf<SendReceipt['consignmentId']>().toEqualTypeOf<string>();
    expectTypeOf<SendReceipt['externalDocId']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<SendReceipt['attachments']>().toExtend<readonly AttachmentDigest[]>();
    expectTypeOf<AttachmentDigest>().toEqualTypeOf<{ filename: string; sha256: string; size: number }>();
  });

  it('FR-031: send takes the SendRequest of its document type', () => {
    expectTypeOf(client.omni.invoices.send).parameter(0).toEqualTypeOf<SendRequest<InvoiceDocument>>();
    expectTypeOf(client.omni.letters.send).parameter(0).toEqualTypeOf<SendRequest<LetterDocument>>();
  });

  it('FR-035: send options are CallOptions plus a boolean test flag, never a string fragment', () => {
    type Opts = NonNullable<Parameters<typeof client.omni.invoices.send>[1]>;
    expectTypeOf<CallOptions & { test?: boolean }>().toExtend<Opts>();
    expectTypeOf<Opts['test']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<{ test: 'true' }>().not.toExtend<Opts>();
  });

  it("FR-031: errors expose outcome as 'not_sent' | 'unknown' and attachments as digests", () => {
    if (!isStralforsError(caught)) return;
    expectTypeOf(caught.outcome).toEqualTypeOf<'not_sent' | 'unknown' | undefined>();
    expectTypeOf(caught.attachments).not.toBeAny();
    expectTypeOf(caught.attachments).toExtend<readonly AttachmentDigest[] | undefined>();
    expectTypeOf<AttachmentDigest[]>().toExtend<NonNullable<typeof caught.attachments>>();
  });
});
