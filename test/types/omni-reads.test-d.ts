import { describe, expectTypeOf, it } from 'vitest';
import {
  createClient,
  type ApiInfo,
  type ApiLifecycle,
  type CallOptions,
  type ChannelList,
  type ClientOptions,
  type DocumentHeader,
  type InvoiceDocument,
  type InvoiceTemplate,
  type LetterDocument,
  type LetterLayout,
  type OmniChannelName,
  type SendRequest,
  type StralforsClient,
} from '../../src/index.js';

declare const client: StralforsClient;

describe('API Omni read types', () => {
  it('FR-030: imported types are not any', () => {
    expectTypeOf(createClient).not.toBeAny();
    expectTypeOf<StralforsClient>().not.toBeAny();
    expectTypeOf<ClientOptions>().not.toBeAny();
    expectTypeOf<CallOptions>().not.toBeAny();
    expectTypeOf<ApiInfo>().not.toBeAny();
    expectTypeOf<ApiLifecycle>().not.toBeAny();
    expectTypeOf<ChannelList>().not.toBeAny();
    expectTypeOf<DocumentHeader>().not.toBeAny();
    expectTypeOf<InvoiceDocument>().not.toBeAny();
    expectTypeOf<LetterDocument>().not.toBeAny();
    expectTypeOf<InvoiceTemplate>().not.toBeAny();
    expectTypeOf<LetterLayout>().not.toBeAny();
    expectTypeOf<OmniChannelName>().not.toBeAny();
  });

  it('FR-030: createClient takes ClientOptions and returns StralforsClient', () => {
    expectTypeOf(createClient).parameters.toEqualTypeOf<[ClientOptions]>();
    expectTypeOf(createClient).returns.toEqualTypeOf<StralforsClient>();
  });

  it('FR-030: scopes resolves to string[]', () => {
    expectTypeOf(client.scopes).returns.resolves.toEqualTypeOf<string[]>();
  });

  it('FR-030: apiInfo resolves to ApiInfo', () => {
    expectTypeOf(client.omni.apiInfo).returns.resolves.toEqualTypeOf<ApiInfo>();
    expectTypeOf(client.omni.apiInfo).parameter(0).toEqualTypeOf<CallOptions | undefined>();
  });

  it('FR-037: ApiLifecycle names the known states and keeps unknown strings', () => {
    expectTypeOf<ApiLifecycle>().toEqualTypeOf<'active' | 'deprecated' | 'retired' | (string & {})>();
    expectTypeOf<ApiInfo['status']>().toEqualTypeOf<ApiLifecycle | undefined>();
    expectTypeOf<'sunset-announced'>().toExtend<ApiLifecycle>();
  });

  it('FR-011: ChannelList is labelled by scope and splits known from unknown names', () => {
    expectTypeOf<ChannelList>().toEqualTypeOf<{ scope: 'client' | 'agreement'; channels: OmniChannelName[]; unknown: string[] }>();
    expectTypeOf(client.omni.invoices.channels).returns.resolves.toEqualTypeOf<ChannelList>();
    expectTypeOf(client.omni.letters.channels).returns.resolves.toEqualTypeOf<ChannelList>();
    expectTypeOf(client.omni.invoices.channels).parameter(0).toEqualTypeOf<{ actionId?: string } | undefined>();
  });

  it('FR-005: invoices.templates resolves to InvoiceTemplate[], letters.templates to LetterLayout[]', () => {
    expectTypeOf(client.omni.invoices.templates).returns.resolves.toEqualTypeOf<InvoiceTemplate[]>();
    expectTypeOf(client.omni.letters.templates).returns.resolves.toEqualTypeOf<LetterLayout[]>();
  });

  it('FR-005: example resolves to the send request of its endpoint document type', () => {
    expectTypeOf(client.omni.invoices.example).returns.resolves.toEqualTypeOf<SendRequest<InvoiceDocument>>();
    expectTypeOf(client.omni.letters.example).returns.resolves.toEqualTypeOf<SendRequest<LetterDocument>>();
    expectTypeOf(client.omni.invoices.example).parameter(0).toHaveProperty('channels').toEqualTypeOf<string | string[]>();
  });

  it('FR-031: an invoice document has an invoice body, a letter document a letter body', () => {
    expectTypeOf<InvoiceDocument['documentHeader']>().toEqualTypeOf<DocumentHeader>();
    expectTypeOf<LetterDocument['documentHeader']>().toEqualTypeOf<DocumentHeader>();
    expectTypeOf<InvoiceDocument>().toHaveProperty('invoice');
    expectTypeOf<LetterDocument>().toHaveProperty('letter');
    expectTypeOf<LetterDocument>().not.toHaveProperty('invoice');
    expectTypeOf<InvoiceDocument>().not.toHaveProperty('letter');
  });

  it('FR-031: channels rejects a non-string agreement id', () => {
    type ChannelsQuery = NonNullable<Parameters<typeof client.omni.invoices.channels>[0]>;
    expectTypeOf<{ actionId: number }>().not.toExtend<ChannelsQuery>();
    expectTypeOf<{ actionId: string }>().toExtend<ChannelsQuery>();
  });

  it('FR-036: apiInfo optionally carries description, contact (name, email, url) and documentation', () => {
    expectTypeOf<{}>().toExtend<ApiInfo>();
    expectTypeOf<ApiInfo['description']>().toEqualTypeOf<ApiInfo['name']>();
    expectTypeOf<ApiInfo['documentation']>().toEqualTypeOf<ApiInfo['name']>();
    type Contact = NonNullable<ApiInfo['contact']>;
    expectTypeOf<keyof Contact>().toEqualTypeOf<'name' | 'email' | 'url'>();
    expectTypeOf<Contact[keyof Contact]>().toExtend<string | undefined>();
  });

  it('FR-036: a template type optionally carries its numeric value beside its name', () => {
    type TemplateType = NonNullable<InvoiceTemplate['type']>;
    expectTypeOf<{}>().toExtend<TemplateType>();
    expectTypeOf<NonNullable<TemplateType['value']>>().toExtend<number>();
  });
});
