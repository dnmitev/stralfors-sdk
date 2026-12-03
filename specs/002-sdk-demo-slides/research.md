# Research: SDK Demo Slides

## R1. Slide tool

- **Decision**: Marp CLI (`@marp-team/marp-cli` 4.5.x) as a dev dependency. One Markdown file
  becomes one self-contained HTML file with the built-in `bespoke` template.
- **Rationale**: Slide source is plain Markdown with `---` separators, so the existing documentation
  example checker can read it unchanged (fenced `ts` blocks). The HTML build needs no browser and no
  bundler; `bespoke` gives keyboard navigation, presenter view with notes (HTML comments) and
  scales slides to the viewport, which covers FR-015. One dev dependency, no runtime dependency
  (Principle II untouched).
- **Alternatives considered**:
  - Slidev: richer (Vue components, live code), but brings a Vite and Vue toolchain into a library
    repository, needs a separate install footprint and a static build step with many files. Its
    code-fence extensions (`ts {2,3}`, Monaco) would need changes to the example checker. Rejected
    as more than a 15-slide deck needs.
  - reveal.js by hand or a custom TypeScript generator: more code to own for the same output.
  - Rendering to PDF or PPTX: needs a headless browser in CI and is not diffable; HTML is enough.

## R2. Keeping code examples current (FR-005)

- **Decision**: Add `docs/slides/*.md` to the default file list of `scripts/check-doc-examples.ts`.
  `npm run docs:check` already runs on every pull request, so a slide example that no longer
  compiles against the built declarations fails CI and prints `<file>:<fence line>`.
- **Rationale**: Reuses the existing checker (SC-011 of feature 001) instead of a second one. Slides
  use the same `declare const` context-line convention the guides use.
- **Alternatives considered**: a separate slide-specific checker (duplicate code); snippets pulled
  from compiled example files by an include syntax (Marp has no include; would need a generator).

## R3. Deck-specific checks

- **Decision**: A small script `scripts/check-slides.ts` (`npm run slides:check`) that fails when:
  the deck has more than 15 content slides (title and closing slide excluded, FR-004); a `ts` block
  has more than 14 lines (readability edge case); the built HTML references any `http(s)://` host
  in `src`, `href` on `link`/`script`, or CSS `url()` (FR-012). Unit-tested with fixture decks like
  the doc-example checker.
- **Rationale**: These are the only spec rules that a machine can check and that nothing else
  already checks. Capability coverage (FR-003) is reviewed by a person and reported by the update
  skill; a machine check on headings would be brittle.
- **Alternatives considered**: a Marp plugin (ties the check to Marp internals); no check (the
  slide budget and offline rendering would erode silently).

## R4. Offline rendering (FR-012)

- **Decision**: Marp config turns off emoji image conversion (`emoji.shortcode` and
  `emoji.unicode` false) so no emoji images load from a CDN; the deck uses the built-in `default`
  theme with system fonts and no remote images. `check-slides` verifies the built output.
- **Rationale**: Marp Core converts emoji to images from a CDN by default; everything else in the
  `bespoke` output is inlined. To confirm during implementation with the built file.
- **Alternatives considered**: self-hosting emoji images (no need; the deck avoids emoji).

## R5. Publishing (FR-010, FR-011, User Story 3)

- **Decision**: A GitHub Actions workflow `slides.yml` on push to `main` with paths
  `docs/slides/**`, `scripts/check-slides.ts` and the workflow itself, plus `workflow_dispatch`.
  Job `build`: `npm ci`, `npm run build`, docs example check on the deck, `slides:check`,
  `slides:build`, `actions/upload-pages-artifact`. Job `deploy` (needs `build`):
  `actions/deploy-pages`, environment `github-pages`, permissions `pages: write`,
  `id-token: write`. Pages source set to "GitHub Actions".
- **Rationale**: A failed build never reaches `deploy`, so the last good deck stays online
  (FR-011). No branch with generated files (`gh-pages`) to keep clean. No vendor calls (FR-014).
- **Alternatives considered**: committing built HTML to a `gh-pages` branch (generated files in
  history, needs a write token); attaching the HTML to releases only (no stable address).
- **Dependency**: GitHub Pages for a private repository needs a paid plan, and a Pages site is
  public either way (except Enterprise private Pages). The maintainer makes the repository public
  or enables Pages on a paid plan; until then, User Stories 1 and 2 work locally and the workflow
  run fails at the deploy step with a visible error.

## R6. Update procedure (FR-008, FR-009)

- **Decision**: One written procedure in `docs/slides/README.md` (for people) and a project skill
  `.claude/skills/update-demo-slides/SKILL.md` that tells the assistant to follow that procedure:
  read `etc/*.api.md` (public API reports), `README.md` and `docs/guides/*.md`; map exports and
  guide topics to the slide areas; edit only `docs/slides/deck.md`; run `docs:check`,
  `slides:check` and `slides:build`; report changed slides and uncovered capabilities.
- **Rationale**: The API reports already list every export and fail CI when stale, so they are the
  most reliable "what the SDK can do" source. The procedure lives once, in the human guide; the
  skill points at it, so the two cannot drift. The skill is short enough to write by hand; a
  skill-authoring helper is optional.
- **Alternatives considered**: a generator that writes slides from the API report (produces
  reference slides, not a demo narrative); a skill with its own copy of the procedure (two copies
  drift).

## R7. Package and safety

- **Decision**: No change. The package `files` allowlist (`dist`, `LICENSE`, `README.md`,
  `CHANGELOG.md`) already excludes `docs/`; `pack:check` enforces it (FR-013). `npm run safety`
  scans all tracked files, including the deck (FR-006). Built output goes to the gitignored
  `reports/slides/`.
- **Changeset**: none; the deck is not a user-visible package change.
