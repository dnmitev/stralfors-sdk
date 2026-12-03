// Synthetic rule trees for the rules parser and the local check (Story 4, FR-012..FR-014).
// Shapes follow the rules answer (id, tag, parameter, criteria strings, one level of
// dependencies); every id, path value and criterion text here is made up for the tests.
import { INVOICE_TYPE_CODES, OMNI_CHANNELS } from '../../../src/index.ts';

/** One rule node as the rules endpoint returns it. */
export interface RawRule {
  id: string;
  tag: string | null;
  parameter: string;
  isRequired: boolean;
  isOptional: boolean;
  ruleCriterias: string[] | null;
  expectedPattern: string | null;
  exampleValue: string | null;
  hasDependencies: boolean;
  dependencyOperator: string | null;
  dependencies: RawRule[];
}

export interface RawRulesResponse {
  channel: string;
  templateStandardId: number;
  emailTemplateStandardId: number;
  rules: RawRule[];
}

export const rawRule = (id: string, parameter: string, criteria: string[] | null, over: Partial<RawRule> = {}): RawRule => ({
  id,
  tag: null,
  parameter,
  isRequired: criteria?.includes('Required') ?? false,
  isOptional: !(criteria?.includes('Required') ?? false),
  ruleCriterias: criteria,
  expectedPattern: null,
  exampleValue: null,
  hasDependencies: (over.dependencies?.length ?? 0) > 0,
  dependencyOperator: null,
  dependencies: [],
  ...over,
});

export const rulesResponse = (rules: RawRule[], channel = 'Print'): RawRulesResponse => ({
  channel,
  templateStandardId: 0,
  emailTemplateStandardId: 0,
  rules,
});

/** The server's full decimal range: a min/max criterion carrying it is no real bound (D-RULES-DECIMAL-BOUNDS). */
export const DECIMAL_LIMIT = '79228162514264337593543950335';

/** One criterion string per known kind (data-model.md Criterion). */
export const CRITERIA = {
  required: 'Required',
  optional: 'Optional',
  required_when: 'RequiredWhen: Document.Invoice.InvoiceTypeCode = 381',
  optional_when: 'OptionalWhen: Document.Invoice.InvoiceTypeCode = 380',
  invalid_when: 'InvalidWhen: Document.Invoice.InvoiceTypeCode = 380',
  array: 'ArrayExpected',
  array_items: 'ArrayWithValidItemsExpected',
  valid_items: 'ValidItems: 380, 381',
  valid_templates: 'ValidTemplates: 0, 2, 3',
  valid_channels: 'ValidChannels: Print, Kivra',
  valid_default_channel: 'ValidDefaultChannel: the agreement names the default channel',
  exact_casing: 'ExactCasingExpected',
  numeric: 'NumericExpected',
  decimal: 'DecimalExpected',
  min_value: 'MinValue: 0',
  max_value: 'MaxValue: 1000',
  max_count: 'MaxCount: Maximum number of items is 3.',
  unique: 'UniqueValueExpected',
  date_not_past: 'DateNotInPastExpected',
  start_not_after_end_date: 'StartDateNotPastEndDateExpected',
  start_not_after_end_time: 'StartTimeNotPastEndTimeExpected',
  file_name: 'FileNameExpected',
  exclusive: 'CanNotBeCombinedWith: BuyerReference',
  has_dependencies: 'HasDependencies (AnyRequired): #9101, #9102',
  validation_criteria: 'ValidationCriteria: (O1E) one of the keyed fields must exist',
  pattern: 'ExpectedPattern: ^[0-9]{3}$',
} as const;

export type KnownKind = keyof typeof CRITERIA;

/** A criterion no known prefix matches (D-RULES-UNKNOWN-KINDS). */
export const UNKNOWN_CRITERION = 'FutureCheckExpected: synthetic text';

/** Every known kind on its own rule, plus one unknown kind (ids 9001..). */
export const KINDS_TREE: RawRulesResponse = rulesResponse([
  ...Object.values(CRITERIA).map((c, i) => rawRule(String(9001 + i), 'Document.Invoice.Note', [c])),
  rawRule('9099', 'Document.Invoice.Note', [UNKNOWN_CRITERION]),
]);

/**
 * Patterns the local check must not enforce (FR-014, D-RULES-DOTNET-PATTERNS), each with a value
 * that a plain JavaScript match would reject.
 */
export const UNSAFE_PATTERNS = {
  /** .NET inline option: does not compile in JavaScript */
  uncompilable: { pattern: '(?i)^[a-z]+$', value: 'ABC' },
  /** .NET string anchors: compile in JavaScript as the literal letters A and z */
  dotnetAnchors: { pattern: '\\A[0-9]+\\z', value: '123' },
  /** \w matches non-ASCII letters in .NET, ASCII only in JavaScript */
  unicodeClass: { pattern: '^\\w+$', value: 'Åsa' },
  /** nested quantifier: catastrophic backtracking */
  backtracking: { pattern: '^(a+)+$', value: `${'a'.repeat(24)}!` },
  /** 501 characters, over the 500-character limit */
  tooLong: { pattern: `^${'a'.repeat(499)}$`, value: 'b' },
} as const;

/** Polynomial backtracking without nested groups: a plain match takes seconds (time budget, FR-014). */
export const SLOW_PATTERN = { pattern: '^a*a*a*a*b$', value: 'a'.repeat(300) } as const;

/** The date the corpus is checked against; due dates in the corpus lie after it. */
export const TODAY = new Date('2026-06-01T08:00:00Z');

// Server-side these patterns accept the corpus values; a plain JavaScript match would reject some.
const CORPUS_PATTERNS = {
  dotnetAnchors: '\\A[A-Z0-9-]+\\z',
  uncompilable: '(?i)^[0-9]+$',
  backtracking: '^([A-Za-z]+ ?)+$',
  tooLong: `^(Synthetic invoice${'|x'.repeat(240)})$`,
} as const;

const ALL_CHANNELS = OMNI_CHANNELS.join(', ');

const headerRules = (): RawRule[] => [
  rawRule('9201', 'Document.DocumentHeader.TimeStamp', ['Required', 'ExpectedPattern: ^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$']),
  rawRule('9202', 'Document.DocumentHeader.ChannelPriority', ['Required', 'ArrayExpected', `ValidChannels: ${ALL_CHANNELS}`, 'ValidDefaultChannel: the agreement names the default channel', 'MaxCount: Maximum number of items is 3.', 'UniqueValueExpected']),
  rawRule('9203', 'Document.DocumentHeader.STT.ExternalDocId', ['Required', 'ExpectedPattern: ^[a-zA-Z0-9-_.]+$']),
  // D-RULES-ARRAY-MARK: a single string inside a list item carries the list mark
  rawRule('9204', 'Document.DocumentHeader.CustomData[].Key', ['ArrayExpected', 'ExpectedPattern: ^[a-zA-Z0-9_]+$']),
  // D-RULES-DOTNET-PATTERNS: \w covers non-ASCII letters on the server
  rawRule('9205', 'Document.DocumentHeader.InternalCustomer.CustomerName', ['ExpectedPattern: ^[\\w ]+$']),
  rawRule('9206', 'Document.DocumentHeader.TemplateParameter.StandardId', ['ValidTemplates: 0, 2, 3']),
];

/** Rules the accepted corpus satisfies on the server, per document type (SC-003). */
export const corpusRules = (type: 'invoices' | 'letters', channel = 'Print'): RawRulesResponse => {
  if (type === 'letters') {
    return rulesResponse([
      ...headerRules(),
      rawRule('9301', 'Document.Letter.Id', ['Required', `ExpectedPattern: ${CORPUS_PATTERNS.dotnetAnchors}`]),
      rawRule('9302', 'Document.Letter.IssueDate', ['Required', 'ExpectedPattern: ^\\d{4}-\\d{2}-\\d{2}$']),
      rawRule('9303', 'Document.Letter.ReceiverParty.Party.PostalAddress.PostalZone', ['NumericExpected']),
      rawRule('9304', 'Document.Letter.ReceiverParty.Party.PartyName[].Name', ['Required', UNKNOWN_CRITERION]),
      rawRule('9305', 'Document.Letter.AdditionalReference[].Attachment.EmbeddedDocumentBinaryObject.Filename', ['ArrayExpected', 'FileNameExpected', 'ValidationCriteria: (VPDF) print criteria']),
      // the letter body spells this key with a capital T; presence is matched case-insensitively
      rawRule('9306', 'Document.Letter.TypeCode', ['Required']),
    ], channel);
  }
  return rulesResponse([
    ...headerRules(),
    rawRule('9401', 'Document.Invoice.Id', ['Required', `ExpectedPattern: ${CORPUS_PATTERNS.dotnetAnchors}`]),
    rawRule('9402', 'Document.Invoice.IssueDate', ['Required', 'ExpectedPattern: ^\\d{4}-\\d{2}-\\d{2}$']),
    rawRule('9403', 'Document.Invoice.InvoiceTypeCode', ['Required', `ValidItems: ${INVOICE_TYPE_CODES.join(', ')}`, 'ExactCasingExpected']),
    rawRule('9404', 'Document.Invoice.Note', [
      'OptionalWhen: Document.Invoice.InvoiceTypeCode = 380',
      UNKNOWN_CRITERION,
      `ExpectedPattern: ${CORPUS_PATTERNS.tooLong}`,
      `ExpectedPattern: ${CORPUS_PATTERNS.backtracking}`,
    ]),
    rawRule('9405', 'Document.Invoice.BuyerReference', ['RequiredWhen: Document.Invoice.InvoiceTypeCode = 381', 'CanNotBeCombinedWith: OrderReference']),
    rawRule('9406', 'Document.Invoice.InvoicePeriod', ['StartDateNotPastEndDateExpected', 'StartTimeNotPastEndTimeExpected']),
    rawRule('9407', 'Document.Invoice.PaymentMeans', ['ArrayWithValidItemsExpected', 'MaxCount: Maximum number of items is 2.'], {
      dependencyOperator: 'AllRequired',
      dependencies: [
        rawRule('9408', 'Document.Invoice.PaymentMeans[].PaymentMeansCode', ['Required', 'ValidItems: 30, 31, 42, 48']),
        rawRule('9409', 'Document.Invoice.PaymentMeans[].PaymentId', ['Required', 'NumericExpected', `ExpectedPattern: ${CORPUS_PATTERNS.uncompilable}`]),
      ],
    }),
    rawRule('9410', 'Document.Invoice.PaymentMeans[].PaymentDueDate', ['DateNotInPastExpected']),
    rawRule('9411', 'Document.Invoice.LegalMonetaryTotal.PayableAmount.Value', ['Required', 'DecimalExpected', `MinValue: -${DECIMAL_LIMIT}`, `MaxValue: ${DECIMAL_LIMIT}`, 'MinValue: 0']),
    rawRule('9412', 'Document.Invoice.InvoiceLine', ['ArrayWithValidItemsExpected', 'MaxCount: Maximum number of lines is 1000.']),
    rawRule('9413', 'Document.Invoice.InvoiceLine[].Id', ['Required', 'NumericExpected', 'UniqueValueExpected']),
    rawRule('9414', 'Document.Invoice.InvoiceLine[].Item.Name', ['Required', 'InvalidWhen: Document.Invoice.InvoiceTypeCode = 999']),
    rawRule('9415', 'Document.Invoice.AdditionalDocumentReference[].Attachment.EmbeddedDocumentBinaryObject.Filename', ['ArrayExpected', 'FileNameExpected']),
    rawRule('9416', 'Document.Invoice.AccountingCustomerParty.Party.PartyName[].Name', ['Required'], {
      dependencyOperator: 'AnyRequired',
      dependencies: [
        rawRule('9417', 'Document.Invoice.AccountingCustomerParty.Party.PostalAddress.PostalZone', ['NumericExpected']),
        rawRule('9418', 'Document.Invoice.AccountingCustomerParty.Party.PostalAddress.CityName', [`ExpectedPattern: ${UNSAFE_PATTERNS.unicodeClass.pattern}`]),
      ],
    }),
  ], channel);
};
