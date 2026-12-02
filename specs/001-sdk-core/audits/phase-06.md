# Phase 06 audit — NO-GO (85)

Scope: T069..T078 + T076a (US4 rules + offline check). Commits: test 3506c96, impl 0899f2b, test
83dd6ee (mutation-gap tests). Base eab0e62. Ids: Story 4 #1–#7, FR-012, FR-013, FR-014, FR-016,
FR-041 part b, SC-003; drift D-RULES-FREE-TEXT, -CONTRACT-SPECIFIC, -TEMPLATE-HIDDEN,
-DOTNET-PATTERNS, -UNKNOWN-KINDS, -ARRAY-MARK, -DECIMAL-BOUNDS.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | FAIL (docs) | Story 4 #1, #2, #4 + FR-012 in test/unit/rules.test.ts, rules-details.test.ts; #3, #7, FR-013/014, SC-003 in test/unit/local-check.test.ts, local-check-details.test.ts; FR-041b in test/property/rules.property.test.ts; #5, FR-016 in test/integration/rules.test.ts. Every test title carries an id. Gap: Story 4 #6 (cache per environment/agreement/channel/template; rules-answer channel list is not the contract's) has no task, no test, and no TSDoc. `rules()` TSDoc (src/omni/documents.ts:20) omits it; only docs/drift.md D-RULES-CONTRACT-SPECIFIC names the cache key; the channel-list caveat is nowhere. T119 is the generic "TSDoc on every export" task and does not own #6. |
| 2 | TDD evidence | PASS | Order 3506c96 < 0899f2b < 83dd6ee. Red at 3506c96 (temp worktree, removed): 102 unit/integration tests fail (`parseRules is not a function` x15 + per-case, `omni[type].rules is not a function` x3) and 3/3 property tests fail; tsc red on missing `rules`. Matches the commit's "105 of 105". 83dd6ee: mutation-gap tests added after impl, test/** only, green on landing (by design). |
| 3 | Role separation | PASS | 3506c96, 83dd6ee: test/** + tasks.md ticks only. 0899f2b: src/**, docs/drift.md, etc/*.api.md, package.json (test:property script), tasks.md; no test/**. `node scripts/check-commit-roles.ts --range eab0e62..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test (824/824, two runs 11.5 s / 11.4 s), test:types (45/45), test:property (3/3, two runs), build, api:check, pack:check, type-coverage (99.50 % / 100 %), safety (gitleaks + denylist, 39 commits clean), test:consumers, commit-roles. Mutation `--mutate src/helpers/rules.ts,src/helpers/local-check.ts`: 93.06 % (rules 94.77, local-check 92.13; 60 survived, 4 no-cov), break 80 met; matches the reported 93.06. |
| 5 | Constitution I–VII + Security | FAIL | Pass parts: no new runtime dep (`node:vm` builtin; lockfile untouched); no logging in src/helpers; fixtures synthetic (ids 9xxx, made-up paths/values); drift entries generic; drift ids cited in src; `rules()` passes `opts` through (abortable); GET, no new retry path. Licence: Apache-2.0 in both repos, the same sole copyright holder, sibling has no NOTICE and no copyright headers, so 4(c)/4(d) impose nothing; "Ported from ..." headers (rules.ts:2, local-check.ts:3) satisfy 4(b); LICENSE ships in `files`. No private content copied. vm sandbox: script text is the constant `re.test(s)` (local-check.ts:94); the pattern goes only to `new RegExp` in the main realm, and the value is passed as data, so pattern text is never evaluated as code. Safe. FAIL, Constitution IV ("MUST NOT reject input the API would accept"): a false rejection is reproducible on the SDK's own documented letter shape. `Letter.TypeCode` (src/types/omni.ts:445, "spelled with a capital T by the API") vs `toJsonPath('Document.Letter.TypeCode')` = `typeCode`. `localCheck({letter:{TypeCode:'X'}}, Required rule)` returns `document.letter.typeCode is required.` (probe against dist). Also uncertain-but-emitted: dependency child `Required` is enforced when its parent is absent (`{invoice:{orderReference:{}}}` + AllRequired parent BuyerReference absent gives finding on orderReference.id), which contradicts the SDK's own hint "When X is present, ... these rules apply" (rules.ts:139). |
| 6 | Test quality | FAIL (minor) | Behavioural via public entry points; local mTLS server for rules(); seeded property tests; no flakes in two runs. Gaps: (a) rulesSchema (src/schemas/omni.ts:676-679) requires `id`/`parameter` string, `dependencies` array-or-absent and `rules` array. The vendor contract marks id, parameter, dependencies and rules all `nullable`, so a `null` in any of them gives a `schema` error for the whole `rules()` call. Untested, and it contradicts parseRules' defensive reads (rules.ts:79-89). Numeric `id` is not a contract risk (contract type is string). (b) local-check.test.ts:66 asserts real wall time `< 500 ms` (vm timeout cannot use fake timers; margin 25x budget; accepted, note). (c) Empty string `''` gives a finding for NumericExpected/DecimalExpected (local-check.ts:160,162) and counts as "set" for CanNotBeCombinedWith (:146); the server's treatment of `''` is unrecorded, so these are not certain. (d) No test for SendRequest-shaped input (`{document:{...}}`): a one-segment rule such as `Document.DocumentHeader` + Required would falsely fire. |
| 7 | Lazy code | PASS | Two flat modules (147 + 228 lines), lookup tables, no factory/interface layers. `ponytail:` marks name ceilings: local-check.ts:10 (500-char values), :49 (textual backtracking screen), :153 (case-insensitive valid items), :121 (cache cap 1000). Exported-but-internal `parseCriterion`/`toJsonPath`/`hintFor` are not re-exported from helpers.ts. No dead code found; the rules.ts:99 `depth - 1` and :42 `i <= 0` survivors are equivalent mutants. |

Judged items:
- valid_items/valid_templates case-insensitive: safe (fewer findings). Exact casing goes to the dry run. Ratified.
- Date margin of one day (local-check.ts:191): only reduces findings. Ratified.
- Rule-level `expectedPattern` as a pattern criterion (rules.ts:84): the contract describes it as
  "the expected value pattern for the field". The sibling does the same. Whether the server enforces it when no
  criterion names it is unrecorded. Needs a drift entry with evidence (spec decision). The same safety
  screens apply, so it is low risk.
- Non-string values not pattern-matched, and values over 500 chars skipped: safe. Ratified.
- `vm.runInContext({timeout:20})`: pattern text is never code (see 5). The 500-match cap bounds the worst case to about 10 s per
  call (R10 accepted). The cache clears at 1000, which also forgets overrun markers; the budget still bounds them. Ratified.
- rulesSchema numeric `id`: not a risk, since the contract says string. A `null` id/parameter/dependencies/rules is a risk (6a).
- Test-writer gaps 1–7:
  1. Input shape / path prefix: Finding.path is `document.<camel>` while server Violation.path is
     the raw `<path>` from `#id:tag:<path>` (src/errors/map.ts:21). The format is unspecified and both share
     `Violation`. Needs a spec decision (data-model.md Finding.path). It is a false-rejection risk only when the caller
     passes the SendRequest wrapper (6d): document or guard it.
  2. ExampleValue kind: becomes `unknown`, so there is a hint but never a finding. No FR-013 risk. Classifying it is an optional spec decision.
  3. expectedPattern: spec/drift decision (above). Low risk.
  4. CanNotBeCombinedWith grammar: only a sibling-key name is resolved. A full path or punctuated text gives no finding (safe).
     `''` counts as set (6c). Spec decision on the grammar; small risk from `''` only.
  5. Letter `TypeCode` casing: CONFIRMED false rejection (item 5). A fix is needed, not just a spec note.
  6. AnyRequired children exemption: works for the tree operator. A text-only `HasDependencies
     (AnyRequired)` without `dependencyOperator` gives findings on every child (probe). Dependency children
     are enforced without their parent present (item 5). Spec decision: children apply only when the
     parent is present (matches the hint text). This is an FR-013 risk.
  7. Budget test timing: real-time bound, accepted (6b). No spec decision.
- Story 4 #6: not owned by T119 (generic). Unowned scope. Assign now (TSDoc on `rules()` and
  `RulesResponse` + api report).

findings:
- src/helpers/local-check.ts:20: high. Key lookup is exact camelCase. `Letter.TypeCode` (src/types/omni.ts:445) and any other non-camel key the API accepts give a false `required` finding (Constitution IV, FR-013). fix: for `required`/`exclusive` presence and for walk navigation, treat an own key that matches case-insensitively as present; run value checks only on the exact key. Add a test with a Required rule on `Document.Letter.TypeCode` and a letter with `TypeCode`, and add a letter-with-TypeCode case to the accepted corpus. owner: test-writer (test first), then implementer.
- src/helpers/local-check.ts:198-225: medium. Dependency child rules are enforced when their parent is absent. A child `Required` under an absent parent is not certain (hint rules.ts:139 says the children apply when the parent is present). fix: skip a child's criteria when the parent rule's value is absent or null. Also exempt children named by a `has_dependencies` AnyRequired criterion when the node has no `dependencyOperator`. owner: test-writer, then implementer.
- src/schemas/omni.ts:676-679: medium. The schema rejects `null` for id, parameter, dependencies and rules, which the vendor contract marks nullable, so `rules()` fails with `schema`. fix: `rules: z.array(z.looseObject({})).nullish()` (parseRules already reads defensively), and widen RuleNode/RulesResponse types to `| null`. Add an integration test with null fields. owner: test-writer, then implementer.
- src/helpers/local-check.ts:146,160,162: low. `''` is treated as certain for numeric, decimal and exclusive, but the server's handling of empty strings is unrecorded. fix: treat `''` like absent for every kind except `required`, or record drift evidence. owner: implementer (test-writer adds cases).
- src/helpers/local-check.ts:187: low. Input shape and Finding.path format are undocumented. A SendRequest-shaped argument makes one-segment Required rules fire. fix: spec decision in data-model.md Finding.path and TSDoc "pass `request.document`". Optionally unwrap `{document}`. owner: orchestrator (spec), then implementer.
- src/omni/documents.ts:20: low. Story 4 #6 is unowned: the cache-key and channel-list caveats are missing from TSDoc. fix: add both to `rules()`/`RulesResponse` TSDoc, update etc/*.api.md, and add a task. owner: orchestrator (task), then implementer.
- docs/drift.md D-RULES-*: low. No entry backs rule-level `expectedPattern` enforcement. fix: add evidence or a drift note, or stop promoting it to a criterion. owner: implementer.
- test/unit/local-check.test.ts:66: info. Real wall-clock bound; accepted. owner: test-writer (none).

deductions: -5 TypeCode exposure depends on a Required rule on Letter.TypeCode existing in real trees (unverified, but reproducible on the SDK's own shape); -5 dependency-child semantics not verified against live API; -3 nullability of real rules responses not observed, only contract; -2 60 mutation survivors sampled, not all reviewed.

## Disputes

- 2026-12-02, test/unit/local-check-details.test.ts:169 (decimal list, `''` -> finding) and :183
  (numeric list, `['']` -> finding). Ruling: AGREE. Remove `''` from both lists, change nothing
  else. Reason: af77ff7 (contracts/public-api.md localCheck notes) decides that `''` counts as
  absent for every kind except Required, which follows this audit's low finding: the server's
  handling of `''` is unrecorded, so a finding is not certain (Constitution IV). Both assertions
  pin the opposite. 818fcda already pins `''` -> no finding for NumericExpected and DecimalExpected
  (test/unit/local-check-audit.test.ts:73-83) and keeps Required on `''` as a finding, so nothing
  is lost and no other assertion is weakened. owner: test-writer.

## Re-audit — ATTENTION (90)

Commits since the verdict: af77ff7 (spec decisions, T078a–c), 818fcda (red tests), 8144e67 (ruling),
fc37de6 (dispute edit), 1e7d6b5 (fixes + TSDoc).

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS | New tests in test/unit/local-check-audit.test.ts and test/integration/rules.test.ts carry FR-013/FR-014/FR-016/SC-003 ids. Story 4 #6 is owned by T078c; the TSDoc is on `rules()` (src/omni/documents.ts:20-26: cache key, rules-answer channel list is not the agreement's) and in the `localCheck` TSDoc; etc/*.api.md updated. Docs scenario, no runtime test (accepted). |
| 2 | TDD evidence | PASS | 818fcda < 1e7d6b5. Red at 818fcda (temp worktree, removed) on asserted behaviour: TypeCode Required, case-insensitive exclusivity, parent-absent child, AnyRequired via criterion text, the `''` kinds, and the SC-003 letter corpus (TypeCode case added). fc37de6 is exactly the ruled change (removes `''` at :169 and :183, nothing else). |
| 3 | Role separation | PASS | 818fcda, fc37de6: test/** (+ tasks.md). 1e7d6b5: src/**, etc/**, tasks.md, no test/**. `node scripts/check-commit-roles.ts --range eab0e62..HEAD` exit 0. |
| 4 | Gates | PASS | Exit 0: lint, typecheck, test 843/843 (two runs), test:types 45/45, test:property 3/3, build, api:check, pack:check, type-coverage (100 % on entry points), safety, test:consumers, commit-roles. Mutation rules.ts + local-check.ts: 91.61 % (local-check 90.30, rules 94.22; 73 survived, 10 no-cov), break 80 met. Matches the implementer's report. |
| 5 | Constitution + Security | PASS | Probes against the rebuilt dist: `{letter:{TypeCode:'X'}}` + Required gives `[]` (was a finding); absent in every casing still gives 1 finding. A parent-absent AllRequired child gives `[]`. AnyRequired via criterion text only gives `[]`. `''` with NumericExpected gives `[]`. The list-valued parent shortcut (local-check.ts:236-240, `resolve` :192-200) only adds a `continue` before `apply`: a child is skipped unless every parent instance is present. It can only remove findings. Null `id` values collapse to `''`, so `parentOf`/`anyGroup` collisions also only remove findings. No new dep, no logging. |
| 6 | Test quality | PASS | Null `rules`/`id`/`parameter`/`dependencies` bodies are covered in test/integration/rules.test.ts (returned as received, no schema error, parseRules does not throw). The `''` cases are pinned, and Required on `''` is still a finding. No flakes in two runs. |
| 7 | Lazy code | PASS | `find`, `present` and `resolve` are each under 10 lines and reuse the existing walk. No new abstraction. |

Previous FAILs: TypeCode false rejection closed; dependency semantics closed; nullable rules closed;
`''` closed; Story 4 #6 closed.

findings:
- docs/drift.md D-RULES-*: low. Still open: no entry backs promoting a rule-level `expectedPattern` to a criterion (src/helpers/rules.ts:84). fix: add drift evidence or a note under D-RULES-DOTNET-PATTERNS. owner: implementer.
- src/helpers/local-check.ts:261: info. Per af77ff7 the walk enters containers under any casing (for example `STT`), then runs exact-key value checks inside them. This is correct if the server binds property names case-insensitively, which is unverified. fix: record drift evidence when observed. owner: implementer (no code change).

deductions: -4 case-insensitive server binding assumed, not observed; -3 expectedPattern enforcement unrecorded; -3 73 survivors sampled, not all reviewed.
