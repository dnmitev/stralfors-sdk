# Quickstart: validate the SDK demo deck

Prerequisites: Node.js 24, `npm ci` done. No credentials needed.

## 1. Build and open (User Story 1, SC-001)

```bash
npm run build && npm run slides:build
open reports/slides/index.html
```

Expected: deck opens; arrow keys move between slides; `p` opens presenter view with notes.

## 2. Examples compile (FR-005, SC-003)

```bash
npm run docs:check
```

Expected: last line counts blocks including `docs/slides/deck.md`, `0 failing`.
Negative check: rename a method in one slide example; the command fails and prints
`docs/slides/deck.md:<line>`.

## 3. Deck rules (FR-004, FR-012)

```bash
npm run slides:check
```

Expected: `slides: <n> content slide(s), 0 finding(s)` with n ≤ 15.
Negative checks: add a 16th content slide, a 15-line `ts` block, or a remote image; each yields one
finding and exit 1.

## 4. Offline (FR-012)

Turn off the network, reload `reports/slides/index.html`: it renders the same.

## 5. Update on demand (User Story 2, SC-004)

Ask Claude: "update the demo slides". Expected: changes only in `docs/slides/deck.md`, checks run
and pass, a report of changed slides and gaps.

## 6. Safety and package (FR-006, FR-013)

```bash
npm run safety && npm run pack:check
```

Expected: both pass; the packed package has no `docs/slides` files.

## 7. Publish (User Story 3, SC-006)

After the repository is public (or Pages is enabled on a paid plan) and Pages source is "GitHub
Actions": merge a slide change to `main`; the `slides` workflow deploys within 10 minutes.
Negative check: break a slide example on a branch and run the workflow by hand; `build` fails and
the published deck stays unchanged.
