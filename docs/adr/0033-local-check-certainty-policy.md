# 0033. Local check certainty policy
Status: Accepted   Date: 2026-12-02
Supersedes: 0013 (certainty part)

Context: `localCheck` checks a document against parsed rules before the server dry run (FR-013,
FR-014). A false rejection is worse than a missed rule (constitution IV). Rule criteria are free
text and new kinds appear without notice (D-RULES-FREE-TEXT, D-RULES-UNKNOWN-KINDS). The first
phase-06 audit was NO-GO (85): the check reported a letter `TypeCode` key (capital T, as the API
spells it) as missing because it looked keys up in exact camelCase only. It also enforced a
dependency child's Required while the parent was absent. Lesson: key casing and dependency scope
are uncertain inputs and must not produce findings.

Decision: report a finding only when the violation is certain; otherwise stay silent and let the
dry run decide. Concretely:
- Unknown criterion kinds give a hint, never a finding. The list mark (`ArrayExpected`) is never enforced.
- Presence (Required, exclusivity, walking the path) matches own keys in any casing. Value checks
  read the exact key only.
- Dependency children apply only when every instance of the parent value is present. Children of
  an AnyRequired parent (by operator or by criterion text) are exempt from their own Required.
- An empty string counts as absent for every kind except Required.
- Allowed-value lists compare case-insensitively. Bounds compare as exact decimals, never floats.
- Date-not-in-past allows one day of margin for the server's time zone. An invalid `today`
  disables the date check.
- Values longer than 500 characters and non-string values get no pattern check (see 0034).
- Never throws; at most 200 findings, sorted by path.

The parser and check are ported from the Apache-2.0 sibling MCP server. Each ported file keeps a
"Ported from ..." header as credit (licence 4(b)); the sibling has no NOTICE to carry over.

Consequences: no false rejections on shapes the SDK itself documents; some real violations are
only caught by the server. Re-audit ATTENTION (90): dependency semantics and real-tree
nullability are not yet verified against the live API.

Alternatives: strict camelCase keys: rejected, false rejection on API-accepted keys. Enforce
children regardless of parent: contradicts the rule hint "when X is present". Report uncertain
cases as warnings: callers would treat them as errors.

Links: FR-013, FR-014; research R10; constitution IV; drift D-RULES-*; contracts/public-api.md
(localCheck); `src/helpers/local-check.ts`, `src/helpers/rules.ts`, `src/types/rules.ts`;
[local-check.md](../diagrams/local-check.md); audits/phase-06.md; commits af77ff7, 1e7d6b5.
