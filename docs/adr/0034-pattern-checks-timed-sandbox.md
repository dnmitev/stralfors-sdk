# 0034. Pattern checks screened and run under a time budget
Status: Accepted   Date: 2026-12-02
Supersedes: 0013 (pattern-safety part)

Context: `ExpectedPattern` values are .NET regular expressions (D-RULES-DOTNET-PATTERNS). Some do
not compile in JavaScript, some compile with a different meaning, and some can backtrack badly.
The rules come from the network, so pattern text is untrusted. No new runtime dependency is
allowed (ADR 0002).

Decision:
- Static screens first. Skip patterns over 500 characters, with .NET-only syntax (`\A`, `\z`,
  `\G`, `\p{..}`, class subtraction), that fail to compile, or with risky shapes (quantified
  group holding a quantifier or alternation, nesting deeper than 5). Skip values outside
  printable ASCII when the pattern uses `\w`, `\d`, `\b`, `\s`, `.` or `$`.
- Pattern text is only passed to `new RegExp`; it is never evaluated as code.
- Each match runs via `vm.Script.runInContext` with a 20 ms timeout. The script is the constant
  `re.test(s)`; the regex and value are passed in as data.
- At most 500 timed matches per call. A pattern that overruns is blacklisted and never tried again.
- Compiled patterns are cached; the cache is cleared at 1000 entries.
- Any skip, overrun or exhausted budget gives no finding.

Consequences: bounded CPU per call with only `node:vm`. Some safe patterns are skipped by the
textual screen; polynomial shapes are caught by the timeout instead. Each timed match costs a
watchdog thread, hence the per-call cap.

Alternatives: `re2`: native dependency with yet another regex dialect. Translate .NET to
JavaScript: large, and a wrong translation would reject valid input. No pattern checks: loses
the most useful hints. Worker thread per match: heavier than the vm timeout.

Links: FR-014; research R10; ADR 0002, 0033; drift D-RULES-DOTNET-PATTERNS;
`src/helpers/local-check.ts`; [local-check.md](../diagrams/local-check.md); commit 0899f2b.
