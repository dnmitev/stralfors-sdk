---
description: "Task list for the SDK demo slides feature"
---

# Tasks: SDK Demo Slides

**Input**: Design documents from `specs/002-sdk-demo-slides/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: Included. Constitution V requires test-first with separate roles: the test-writer
commits failing tests (touching `test/**` only), then the implementer makes them pass (never
touching `test/**`).

**Organization**: Tasks are grouped by user story so each story can be delivered and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 present, US2 update on demand, US3 share by link

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tooling the deck and its checks need

- [X] T001 Add `@marp-team/marp-cli` 4.5.x as a dev dependency and the scripts `slides:build`, `slides:preview` and `slides:check` exactly as in contracts/npm-scripts.md, in package.json and package-lock.json (research R1)
- [X] T002 [P] Create .marprc.yml with the `bespoke` template, HTML output, `html: false` and emoji image conversion off (`emoji.shortcode: false`, `emoji.unicode: false`), per research R4

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Deck checks that every story relies on

**⚠️ CRITICAL**: No story work starts until the checks exist, so the deck is never written unchecked.

### Tests (test-writer, commit first, must fail)

- [X] T003 [P] Create fixture decks test/fixtures/slides/ok.md (title, 3 content slides, closing slide, one 14-line `ts` block), test/fixtures/slides/too-many.md (16 content slides), test/fixtures/slides/long-snippet.md (one 15-line `ts` block on a known fence line) and test/fixtures/slides/remote.html (one `<img src>` and one CSS `url()` to an outside host, one inline `data:` image), all synthetic
- [X] T004 [P] Write test/unit/slides.test.ts that spawns `node scripts/check-slides.ts` like test/unit/doc-examples.test.ts does and asserts, per contracts/npm-scripts.md: ok.md exits 0 and prints `slides: 3 content slide(s), 0 finding(s)`; too-many.md exits 1 naming 16 and the limit (data-model.md Deck.Rules); long-snippet.md exits 1 naming `<file>:<fence line>` and 15 lines (data-model.md Slide.Code example); remote.html exits 1 naming the host but not the full URL, and the `data:` image is not a finding (FR-012); a deck path only (no HTML) runs the source checks alone

### Implementation (implementer, makes T004 pass)

- [X] T005 Implement scripts/check-slides.ts per contracts/npm-scripts.md: split the deck into slides on `---` lines outside code fences, ignore front matter, count content slides as all slides minus first and last (data-model.md Deck.Rules), flag `ts` blocks over 14 lines with `<file>:<fence line>` (data-model.md Slide.Code example), and, when an HTML path is given, flag `http(s)://` hosts in `src`, `href` and CSS `url()` printing the host only (FR-012)
- [X] T006 Add `docs/slides/*.md` to the default file list in scripts/check-doc-examples.ts (research R2, FR-005); one-line list change with no new logic, verified by T008 where the `docs:check` summary counts docs/slides/deck.md

**Checkpoint**: `npm test` passes; `npm run slides:check -- test/fixtures/slides/ok.md` reports 0 findings.

---

## Phase 3: User Story 1 - Present the SDK to the development team (Priority: P1) 🎯 MVP

**Goal**: A short, checked deck that builds to one offline HTML file.

**Independent Test**: quickstart.md steps 1–4: build, open, step through every slide; `docs:check` and `slides:check` pass; deck renders offline.

### Implementation for User Story 1

- [X] T007 [US1] Write docs/slides/deck.md: Marp front matter and the title slide with "Updated 2026-12-03" (data-model.md Deck.Front matter, Deck.Date line), then one slide per capability area in the order of data-model.md "Capability areas", content restated from README.md and docs/guides/*.md only, synthetic values only (FR-003, FR-006, FR-007), code in plain ` ```ts ` blocks within data-model.md Slide.Code example limits, output in ` ```text ` blocks, presenter notes as HTML comments (data-model.md Slide.Notes), no emoji or remote images (contracts/deck-format.md)
- [X] T008 [US1] Run `npm run build`, `npm run docs:check`, `npm run slides:build`, `npm run slides:check` and fix docs/slides/deck.md until all pass with at most 15 content slides (FR-004, FR-005, FR-012)
- [X] T009 [US1] Open reports/slides/index.html in a browser: check keyboard navigation, presenter view with notes, readability at a phone-sized viewport and offline rendering; adjust docs/slides/deck.md if a slide overflows (FR-015, quickstart.md step 4)

**Checkpoint**: The deck can be presented from a local build.

---

## Phase 4: User Story 2 - Update the deck on demand (Priority: P2)

**Goal**: One procedure, usable by a person or by Claude, to bring the deck in line with the SDK.

**Independent Test**: quickstart.md step 5: on a scratch branch rename an option used on a slide, run the skill; it edits only docs/slides/deck.md (or `docs:check` names the slide) and reports changes and gaps.

### Implementation for User Story 2

- [X] T010 [P] [US2] Write docs/slides/README.md with the sections of contracts/deck-format.md "Human guide": build and present, the numbered update procedure (read etc/*.api.md, README.md, docs/guides/*.md; compare with the capability table in data-model.md; edit only docs/slides/deck.md; bump data-model.md Deck.Date line; run the four checks; report changed slides and gaps), publishing, and rules (FR-008, FR-009)
- [X] T011 [P] [US2] Write .claude/skills/update-demo-slides/SKILL.md per contracts/deck-format.md "Skill": front matter `name` and `description`, a pointer to docs/slides/README.md § Update procedure, and the assistant-only rules (edit only the deck, no live call output or private sources, end with the change and gap report) (FR-008)
- [X] T012 [US2] Dry-run the procedure: on a scratch branch rename a public option used on a slide, confirm `npm run docs:check` fails naming docs/slides/deck.md and the line, run the skill, confirm the diff touches only docs/slides/deck.md and the report names the slide; discard the branch (US2 acceptance 1–3)

**Checkpoint**: Deck refresh works by hand and through Claude.

---

## Phase 5: User Story 3 - Share the deck by link (Priority: P3)

**Goal**: The deck is published from `main` to GitHub Pages and keeps the last good version on failure.

**Independent Test**: quickstart.md step 7: merge a slide change, the Pages address shows it within 10 minutes; a broken build leaves the published deck unchanged.

### Implementation for User Story 3

- [X] T013 [US3] Write .github/workflows/slides.yml per contracts/npm-scripts.md: triggers, `build` job (checkout, Node 24, `npm ci`, `npm run build`, doc example check on the deck, `slides:build`, `slides:check`, `actions/upload-pages-artifact` from reports/slides), `deploy` job (`needs: build`, environment `github-pages`, `actions/deploy-pages`), permissions and concurrency as listed, actions pinned to major tags like .github/workflows/ci.yml (FR-010, FR-011, FR-014)
- [X] T014 [US3] Add the Pages setup to docs/slides/README.md § Publishing: Pages source "GitHub Actions", the repository visibility or paid-plan dependency, and the resulting address (research R5)
- [X] T015 [US3] Maintainer action, outside the code: decide repository visibility, enable Pages with source "GitHub Actions", run the workflow by `workflow_dispatch`, record the deck address in docs/slides/README.md and the README.md Documentation list — done: repository public, Pages source GitHub Actions, deck at https://dnmitev.github.io/stralfors-sdk/

**Checkpoint**: The deck is reachable by link and rebuilds on merge.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T016 [P] Add a "Demo slides" link to the README.md Documentation list pointing at docs/slides/README.md (and at the Pages address once T015 is done)
- [X] T017 Run the full gate set locally: `npm run lint`, `npm run typecheck`, `npm test`, `npm run docs:check`, `npm run safety`, `npm run pack:check` (FR-006, FR-013); confirm the packed package has no docs/slides files
- [X] T018 Run quickstart.md steps 1–6 and record results
- [X] T019 Phase audit by the phase-auditor agent: traceability of FR-001..FR-015 and SC-001..SC-007 to tasks, TDD evidence for T003, T004 and T005, role separation, gates, constitution; record the verdict in specs/002-sdk-demo-slides/ — verdict ATTENTION (82), findings fixed, see audit.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none
- **Foundational (Phase 2)**: after Setup; T003–T004 (tests) before T005–T006 (implementation)
- **US1 (Phase 3)**: after Foundational
- **US2 (Phase 4)**: after US1 (the procedure updates an existing deck); T010 and T011 can be written in parallel with US1 but T012 needs the deck
- **US3 (Phase 5)**: after US1 (needs a deck to publish); independent of US2. T015 is blocked on the maintainer's visibility decision
- **Polish (Phase 6)**: after the stories you ship

### Within Each Phase

- Test-writer commits failing tests first; implementer commits code without touching `test/**`
- T007 before T008 before T009

### Parallel Opportunities

- T001 and T002
- T003 and T004
- T010 and T011
- T013 can be written while US2 is in progress
- T016 beside T017

---

## Parallel Example: Phase 2 tests

```bash
Task: "Create fixture decks in test/fixtures/slides/"
Task: "Write test/unit/slides.test.ts for scripts/check-slides.ts"
```

## Parallel Example: User Story 2

```bash
Task: "Write docs/slides/README.md with the update procedure"
Task: "Write .claude/skills/update-demo-slides/SKILL.md pointing at it"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup, Phase 2 checks (test-first)
2. Phase 3: write and check the deck
3. Stop and present from the local build

### Incremental Delivery

1. MVP: local deck (US1)
2. Add the update procedure and skill (US2)
3. Add Pages publishing once the repository is public (US3)

---

## Notes

- No Changesets entry: nothing in the published package changes (research R7)
- No mutation target: `check-slides` is tooling, not a core logic module (Constitution V)
- Commit after each task or logical group, with the test/implementation role in the commit type
