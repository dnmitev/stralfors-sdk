# 0013. Local checks report only certain violations
Status: Superseded by 0033, 0034   Date: 2026-12-02

Context: The API enforces rules it does not document. Late rejections are costly; false
rejections are worse (constitution IV; FR-013, FR-014). Vendor rule patterns are .NET regular
expressions and can behave differently in JavaScript or backtrack badly.

Decision: Port the rule-criterion parser (prefix grammar for 27 known kinds plus `unknown`) and
the local check. Skip patterns that are longer than 500 characters, .NET-only, divergent in
JavaScript or at risk of catastrophic backtracking. Run each match under a 20 ms budget via
`vm.Script.runInContext({ timeout })`, at most 500 timed matches per call. Anything uncertain
yields no finding; the server dry run decides.

Consequences: Useful hints with no false rejections. Some rules are only caught by the server.

Alternatives: `re2`: native dependency with yet another regex semantics. No pattern checks:
loses the most useful hints.

Links: research R10; constitution IV; FR-013, FR-014; `src/helpers/local-check.ts` (planned).
