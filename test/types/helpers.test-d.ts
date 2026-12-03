import { describe, expectTypeOf, it } from 'vitest';
import type { Credentials, StralforsClient } from '../../src/index.js';
import { digitsOnly, formatTimestamp, hintsFor, localCheck, parseRules, pdfAttachment, type EmbeddedDocumentBinaryObject, type Finding, type Rule, type RulesResponse } from '../../src/helpers.js';

declare const client: StralforsClient;
declare const rules: Rule[];
declare const rulesResponse: RulesResponse;

describe('helper and client method types (T123, SC-010)', () => {
  it('SC-010: parseRules takes a RulesResponse and returns Rule[]', () => {
    expectTypeOf(parseRules).parameters.toEqualTypeOf<[RulesResponse]>();
    expectTypeOf(parseRules).returns.toEqualTypeOf<Rule[]>();
    // @ts-expect-error a bare array is not a rules answer
    parseRules([]);
    // @ts-expect-error a string is not a rules answer
    parseRules('rules');
  });

  it('SC-010: hintsFor takes a Rule and returns string[]', () => {
    expectTypeOf(hintsFor).parameters.toEqualTypeOf<[Rule]>();
    expectTypeOf(hintsFor).returns.toEqualTypeOf<string[]>();
    // @ts-expect-error a rules answer is not a rule
    hintsFor(rulesResponse);
  });

  it('SC-010: localCheck takes (unknown, readonly Rule[], Date?) and returns Finding[]', () => {
    expectTypeOf(localCheck).parameter(0).toEqualTypeOf<unknown>();
    expectTypeOf(localCheck).parameter(1).toEqualTypeOf<readonly Rule[]>();
    expectTypeOf(localCheck).parameter(2).toEqualTypeOf<Date | undefined>();
    expectTypeOf(localCheck).returns.toEqualTypeOf<Finding[]>();
    // @ts-expect-error rules must be parsed Rule[], not a raw answer
    localCheck({}, rulesResponse);
    // @ts-expect-error today is a Date, not a string
    localCheck({}, rules, '2026-01-01');
  });

  it('SC-010: formatTimestamp takes a Date and returns string', () => {
    expectTypeOf(formatTimestamp).parameters.toEqualTypeOf<[Date]>();
    expectTypeOf(formatTimestamp).returns.toEqualTypeOf<string>();
    // @ts-expect-error a string is not a Date
    formatTimestamp('2026-01-01T00:00:00Z');
  });

  it('SC-010: digitsOnly takes a string and returns string', () => {
    expectTypeOf(digitsOnly).parameters.toEqualTypeOf<[string]>();
    expectTypeOf(digitsOnly).returns.toEqualTypeOf<string>();
    // @ts-expect-error a number is not a string
    digitsOnly(12345);
  });

  it('SC-010: pdfAttachment takes bytes and a filename and returns the object, digest and size', () => {
    expectTypeOf(pdfAttachment).parameters.toEqualTypeOf<[bytes: Uint8Array, filename: string]>();
    expectTypeOf(pdfAttachment).returns.toEqualTypeOf<{ object: EmbeddedDocumentBinaryObject; sha256: string; size: number }>();
    // @ts-expect-error a base64 string is not bytes
    pdfAttachment('AAAA', 'a.pdf');
    // @ts-expect-error the filename is required
    pdfAttachment(new Uint8Array());
  });

  it('SC-010: setCredentials takes Credentials and returns void; close returns Promise<void>', () => {
    expectTypeOf(client.setCredentials).parameters.toEqualTypeOf<[Credentials]>();
    expectTypeOf(client.setCredentials).returns.toEqualTypeOf<void>();
    expectTypeOf(client.close).parameters.toEqualTypeOf<[]>();
    expectTypeOf(client.close).returns.toEqualTypeOf<Promise<void>>();
    // @ts-expect-error credentials are required
    client.setCredentials();
    // @ts-expect-error close takes no arguments
    client.close(true);
  });
});
