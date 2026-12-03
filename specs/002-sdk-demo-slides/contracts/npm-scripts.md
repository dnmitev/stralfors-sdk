# Contract: npm scripts and workflow

| Command | Does | Exit |
|---|---|---|
| `npm run slides:build` | `marp docs/slides/deck.md -o reports/slides/index.html` | non-zero on Marp error |
| `npm run slides:preview` | Marp server/watch mode on the deck for live editing | — |
| `npm run slides:check` | `node scripts/check-slides.ts docs/slides/deck.md reports/slides/index.html` | 1 with one line per finding |
| `npm run docs:check` | Existing; now also compiles `ts` blocks in `docs/slides/*.md` | 1 with `<file>:<line>` per failing block |

## `scripts/check-slides.ts`

Usage: `node scripts/check-slides.ts <deck.md> [built.html]`

Findings (each one line, stderr):

- `<deck>: N content slides, limit 15`
- `<deck>:<fence line>: ts block has N lines, limit 14`
- `<html>: remote reference to <host>` (host only, never the full URL)

Last stdout line: `slides: <n> content slide(s), <m> finding(s)`. The built HTML argument is optional
so the source checks run without a build.

## `.github/workflows/slides.yml`

- Triggers: `push` to `main` with paths `docs/slides/**`, `scripts/check-slides.ts`,
  `.marprc.yml`, `.github/workflows/slides.yml`; `workflow_dispatch`.
- `build` job: checkout, Node 24, `npm ci`, `npm run build`,
  `node scripts/check-doc-examples.ts docs/slides/deck.md`, `npm run slides:build`,
  `npm run slides:check`, upload `reports/slides` as the Pages artifact.
- `deploy` job: `needs: build`, environment `github-pages`, `actions/deploy-pages`.
- Permissions: `contents: read`, `pages: write`, `id-token: write`. Concurrency group `pages`,
  no cancel of a running deploy.
- No secrets, no vendor calls.
