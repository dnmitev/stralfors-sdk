# Implementation Plan: SDK Demo Slides

**Branch**: `002-sdk-demo-slides` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-sdk-demo-slides/spec.md`

## Summary

A short Marp deck (`docs/slides/deck.md`) that demos the SDK to developers, built into one
self-contained HTML file. Code examples on slides are compiled against the SDK's public types by the
existing documentation example checker, so the deck fails CI when it goes stale. A small check
script guards the slide budget, snippet length and offline rendering. A Claude skill plus a written
guide make on-demand refreshes repeatable. A GitHub Actions workflow publishes the deck to GitHub
Pages when its source changes on `main`. See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6 scripts run directly by Node.js 24 (as the existing `scripts/*.ts`)

**Primary Dependencies**: `@marp-team/marp-cli` 4.5.x (dev dependency only)

**Storage**: Files: `docs/slides/deck.md` (source), `reports/slides/index.html` (gitignored build)

**Testing**: Vitest unit tests for `scripts/check-slides.ts` with fixture decks; `docs:check` for slide code examples

**Target Platform**: Current desktop and mobile browsers; GitHub Pages for hosting

**Project Type**: Documentation asset and tooling inside the existing library repository

**Performance Goals**: Build in under 1 minute locally; publish within 10 minutes of merge (SC-006)

**Constraints**: Offline rendering (no third-party hosts); at most 15 content slides; snippets at most 14 lines; no vendor API calls; public-safe content

**Scale/Scope**: One deck, about 15 slides, one maintainer audience of a single development team

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Public-safe repository | Deck uses synthetic data only; `safety` scans it; names no employer, client or internal consumer; `docs/` is outside the package allowlist; `pack:check` unchanged | Pass |
| II. Strict TypeScript, minimal runtime | No runtime dependency added; Marp is a dev dependency; scripts are strict TypeScript like the others | Pass |
| III. Typed errors without identity leaks | Error slide shows `kind` branching with synthetic values only | Pass |
| IV. Hidden validations | Not touched | N/A |
| V. Test-first, mutation | `check-slides` gets failing tests first (test-writer), then code (implementer); not a core logic module, so no mutation target; CI makes no vendor calls; slide examples compile in CI (docs examples rule) | Pass |
| VI. Versioning and release | No package change, no Changesets entry needed | Pass |
| VII. Drift as generic facts | Deck restates README and guides; no new API claims | Pass |
| Workflow gates | Spec, plan, tasks precede work; phase audit at end; PR states principles touched | Pass |

No violations; Complexity Tracking left empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-sdk-demo-slides/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── npm-scripts.md
│   └── deck-format.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
docs/slides/
├── deck.md              # Marp slide source (the deck)
└── README.md            # How to build, present and update the deck (human procedure)
.marprc.yml              # Marp options: bespoke template, HTML output, emoji images off
scripts/
├── check-doc-examples.ts   # changed: default list adds docs/slides/*.md
└── check-slides.ts         # new: slide budget, snippet length, offline output
test/unit/slides.test.ts    # new: unit tests for check-slides
test/fixtures/slides/       # new: ok.md, too-many.md, long-snippet.md, remote.html
.claude/skills/update-demo-slides/SKILL.md   # new: assistant update procedure (points to docs/slides/README.md)
.github/workflows/slides.yml                 # new: build, check, deploy to Pages
package.json             # scripts slides:build, slides:check, slides:preview; devDependency marp-cli
```

**Structure Decision**: The deck lives under `docs/` with the other public documentation, so the
existing safety scan and the package allowlist already treat it correctly. Tooling follows the
existing `scripts/*.ts` plus `test/unit` pattern.

## Complexity Tracking

None.
