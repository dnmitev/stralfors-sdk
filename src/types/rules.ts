// Rule trees and the offline check (FR-012..FR-014, data-model.md Rules and local check).
import type { Violation } from '../errors/error.js';

/** One rule node as the rules endpoint returns it; children sit one level deep in `dependencies`. */
export interface RuleNode {
  id: string | null;
  tag?: string | null;
  /** PascalCase path, `[]` marks a list */
  parameter: string | null;
  isRequired?: boolean;
  isOptional?: boolean;
  /** criterion strings, free text (D-RULES-FREE-TEXT) */
  ruleCriterias?: readonly string[] | null;
  expectedPattern?: string | null;
  exampleValue?: string | null;
  hasDependencies?: boolean;
  dependencyOperator?: string | null;
  dependencies?: readonly RuleNode[] | null;
}

/** Rules answer, returned as received (FR-005). Rules differ per agreement (D-RULES-CONTRACT-SPECIFIC). */
export interface RulesResponse {
  channel?: string;
  templateStandardId?: number;
  emailTemplateStandardId?: number;
  rules?: readonly RuleNode[] | null;
}

/** One classified criterion; `raw` is the vendor text it came from. */
export type Criterion = { raw: string } & (
  | {
      kind:
        | 'required'
        | 'optional'
        | 'array'
        | 'array_items'
        | 'valid_default_channel'
        | 'exact_casing'
        | 'numeric'
        | 'decimal'
        | 'unique'
        | 'date_not_past'
        | 'start_not_after_end_date'
        | 'start_not_after_end_time'
        | 'file_name';
    }
  | { kind: 'valid_items' | 'valid_templates' | 'valid_channels'; values: string[] }
  | { kind: 'required_when' | 'optional_when' | 'invalid_when'; condition: string }
  | { kind: 'min_value' | 'max_value' | 'max_count'; value: string }
  | { kind: 'exclusive'; field: string }
  | { kind: 'has_dependencies'; operator: 'AnyRequired' | 'AllRequired'; ids: string[] }
  | { kind: 'validation_criteria'; text: string }
  | { kind: 'pattern'; pattern: string }
  /** a criterion no known prefix matches (D-RULES-UNKNOWN-KINDS) */
  | { kind: 'unknown' }
);

/** One parsed rule; dependency children are rules of their own. */
export interface Rule {
  id: string;
  tag: string | null;
  /** PascalCase, `[]` for lists */
  parameter: string;
  /** camelCase JSON path derived from `parameter` */
  jsonPath: string;
  criteria: Criterion[];
  expectedPattern: string | null;
  exampleValue: string | null;
  dependencyOperator: 'AnyRequired' | 'AllRequired' | null;
  /** ids of the child rules (tree depth 1) */
  dependsOn: string[];
}

/** A violation the offline check is certain of; `message` is a fixed template that never echoes the value. */
export interface Finding extends Violation {
  message: string;
}
