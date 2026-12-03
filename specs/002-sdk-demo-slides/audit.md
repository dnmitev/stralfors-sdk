# Feature 002 (SDK demo slides) audit — ATTENTION (82)

Range audited: `4c09809..HEAD`; feature commits 6f5a9e9 (spec), 962646e (T001-T002), 27a0c6e (tests T003-T004),
0089790 (impl T005-T006), 2bbd2a7 (T007-T014, T016, T017). Audited 2026-12-03 on `002-sdk-demo-slides` @ 2bbd2a7.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Traceability | PASS (minor gaps) | Every FR-001..FR-015 maps to a task; FR-004/FR-012 cited in scripts/check-slides.ts:1 and every test in test/unit/slides.test.ts; no test without an id. FR-002 and SC-002..SC-005 are not cited by id in tasks.md (implicitly T001, T004/T005, T006+ci.yml:39, T012, T017). SC-006 blocked on T015; SC-007 is a post-session survey, not checkable in code. |
| 2 | TDD evidence | PASS | 27a0c6e precedes 0089790. Temp worktree at 27a0c6e (removed): `vitest run test/unit/slides.test.ts` -> 5 failed of 5, on asserted behaviour (`expected 1 to be +0`, `expected 'node:internal/modules/cjs/loader…' to contain 'test/fixtures/slides/too-many.md: 16 …'`); script absent at that commit. Green at HEAD. |
| 3 | Role separation | PASS | `node scripts/check-commit-roles.ts --range 4c09809..HEAD` exit 0. 27a0c6e touches only test/**; 0089790 touches only scripts/**; 962646e/2bbd2a7 touch no test/**. |
| 4 | Gates | PASS | lint 0; typecheck 0; `npm test` 1340 passed / 2 skipped, twice; docs:check `29 ts block(s) in 8 file(s), 0 failing` (deck included); slides:build ok; slides:check `slides: 15 content slide(s), 0 finding(s)`; safety `ok` (gitleaks 137 commits, no leaks); pack:check 0, `npm pack --dry-run` lists no slides files; roles 0. Mutation N/A (tooling, tasks.md Notes). |
| 5 | Constitution I-VII + Security | PASS | I: deck/README/skill/fixtures use synthetic values only (`example-client-id`, `190001019999`, `900001`, `*.example.com`); grep for private consumer/employer/internal names in docs/slides, skill, specs/002, fixtures: 0 hits; deck states "not affiliated". II: `dependencies` unchanged (undici, zod); `@marp-team/marp-cli` is devDependency only. V: test-first, roles separated. FR-014: no vendor calls in build, check or workflow; workflow uses no secrets; deploy job alone has `pages: write`/`id-token: write`. `.marprc.yml` `html: false`, emoji CDN off; built HTML has no remote src/href. |
| 6 | Test quality | PASS (minor) | Black-box spawn of the script; fixtures cover 14-line boundary, `---` inside a fence, front matter, xmlns, comment URL, `data:` image, host-only output. Gaps: no fixture for `srcset` or a deck without front matter. No flakes over 2 runs. |
| 7 | Lazy code | PASS | check-slides.ts 42 lines, no abstraction; check-doc-examples.ts one-line glob change; skill is a pointer to docs/slides/README.md (single source); workflow minimal. No dead code or speculative config. |

findings:
- specs/002-sdk-demo-slides/tasks.md:T012, T018: minor US2 acceptance 2 and SC-004 unverified: the update-demo-slides skill was never run end to end; only the stale-example failure is proven (reproduced by auditor: `apiInfo`->`apiInfoX` in a copy gives `<file>:50` / `line 63: Property 'apiInfoX' does not exist`, `1 failing`). fix: run the skill once on a scratch branch, confirm the diff is deck.md only and the report names slide and gaps, tick T012/T018 with the result. owner: implementer.
- docs/slides/deck.md:5 (`size: 16:9`): minor FR-015 / US3 acceptance 3: phone portrait shows letterboxed slides, 14-line code blocks unreadable. fix: state "rotate phone to landscape" in docs/slides/README.md § Build and present and narrow FR-015 wording to landscape, or accept as known limit in spec. owner: implementer.
- .github/workflows/ci.yml:39: minor slide budget, snippet length and offline checks run only on push to main (slides.yml), not on PRs; a PR breaking them merges and fails only at deploy (last good deck stays). fix: add `node scripts/check-slides.ts docs/slides/deck.md` after docs:check in ci.yml. owner: implementer.
- docs/slides/deck.md:73: minor "Automatic checks on every call" overstates docs/guides/validation.md:5 ("run inside `validate` and `send`"). fix: "on every `validate` and `send`". owner: implementer.
- docs/slides/deck.md:205: minor "Search by invoice number, external document id and more" vs docs/guides/tracking.md:8 (exactly one of three keys). fix: "Search by one key: invoice number, external document id or tracking document id". owner: implementer.
- docs/slides/deck.md:214-221: minor error table merges `upstream` into the `rate_limited timeout` row and omits `config`, `cancelled`, `not_dry_run`; column header "Retry" vs README `retryable`. fix: header `retryable`, own row for `upstream`; omissions acceptable with the ERROR_KINDS note. owner: implementer.
- scripts/check-doc-examples.ts:15: minor FR-005 says a mismatch "names the slide"; output names `<file>:<fence line>` and the error line, not slide number or heading. fix: accept file:line in spec FR-005 wording, or no change. owner: implementer (spec wording).
- specs/002-sdk-demo-slides/tasks.md: minor FR-002, SC-002..SC-005 not cited by id in any task. fix: add ids to T001, T008, T012, T017. owner: implementer (docs).
- specs/002-sdk-demo-slides/spec.md:7: minor Status still "Draft". fix: set to the delivered status. owner: implementer.
- T015 (maintainer action, Pages + visibility): not a defect; documented in docs/slides/README.md § Publishing as a one-time setup and in spec Edge Cases. SC-006 stays unverified until done. owner: maintainer.
- scripts/safety.ts:1-5: info SC-005 "built deck" is not scanned (gitleaks covers tracked files/history; reports/ is gitignored). Built HTML derives only from deck.md, so risk is low. fix: none required. owner: none.

deductions: -6 skill never executed end to end (T012/T018, US2 acc 2, SC-004); -4 FR-015 phone portrait readability; -3 deck rules not enforced on PRs; -3 three deck wording inaccuracies vs README/guides; -2 traceability id gaps and Draft status.

## Follow-up (orchestrator)

- T012 and T018: the update skill was run end to end in a separate worktree (about 1 minute, one
  wording fix on slide 5, all four checks passed). Its unclear-step notes were folded into
  docs/slides/README.md and the skill.
- CI now runs `check-slides.ts` on pull requests; deck wording matches the guides; FR-005 and
  FR-015 wording narrowed to what is checked; phone landscape note added.
- Open: T015 (repository visibility and Pages setup) is a maintainer action; SC-006 stays unverified until it is done.
