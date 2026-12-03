# Data Model: SDK Demo Slides

No stored data. The "entities" are parts of the deck source file.

## Deck (`docs/slides/deck.md`)

- **Front matter**: `marp: true`, `theme: default`, `paginate: true`, `title`.
- **Slides**: ordered, separated by `---` lines outside code fences.
- **Date line**: the title slide shows "Updated YYYY-MM-DD"; the update procedure bumps it.
- **Rules**: at most 15 content slides (all slides minus the first and the last); no remote
  images; synthetic data only.

## Slide

- **Heading**: one `#` or `##` line.
- **Body**: short bullets.
- **Code example** (optional): one fenced `ts` block, at most 14 lines, compiled by `docs:check`.
  Context the reader does not need goes in `declare const` lines, as in the guides.
- **Output** (optional): a fenced `text` block with synthetic output (not compiled).
- **Notes** (optional): HTML comments, shown in presenter view.

## Capability areas (slide order)

| # | Area | Source of truth |
|---|---|---|
| 0 | Title | README intro |
| 1 | Why this SDK | README intro |
| 2 | Install and entry points (main and `/helpers`) | README Install, `etc/*.api.md` |
| 3 | Create a client, credentials, API info call | README Quickstart, Credentials |
| 4 | Validation in three layers | docs/guides/validation.md |
| 5 | Offline check with the rule tree (`localCheck`) | docs/guides/validation.md |
| 6 | Server dry run (`validate`) | docs/guides/validation.md |
| 7 | Sending: two outcomes, no retry | README Errors, docs/guides/sending.md |
| 8 | Sending in code | README Errors |
| 9 | PROD warning | README PROD warning |
| 10 | Channel Lookup | docs/guides/lookup.md |
| 11 | Track & Trace | docs/guides/tracking.md |
| 12 | Typed errors by `kind`, no identity leaks | README Errors |
| 13 | `onEvent` observability hook | docs/guides/logging-and-tracing.md |
| 14 | How it is built | constitution summary |
| 15 | Read more | README Documentation |
| end | Questions | — |

The update procedure keeps this table and the deck in step; a capability in the API reports or
guides without a row is reported as a gap.

## Update run (state)

`requested` → `sources read` → `slides edited` → `checks passed` | `checks failed (slide named)` →
`reported` (changed slides, gaps).
