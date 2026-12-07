# SDK demo slides

A short deck that demos the SDK to developers: [`deck.md`](deck.md), written in
[Marp](https://marp.app/) Markdown and built into one self-contained HTML file.

Live deck: <https://dnmitev.github.io/stralfors-sdk/>

## Build and present

```sh
npm ci
npm run slides:build      # writes reports/slides/index.html
npm run slides:preview    # live preview server while editing
```

Open `reports/slides/index.html` in a browser. Arrow keys move between slides, `p` opens the
presenter view with the notes, `f` goes full screen. The file works offline. On a phone, turn
it to landscape: slides are 16:9 and code is too small to read in portrait.

## Update procedure

Use this after the SDK changes, by hand or by asking Claude ("update the demo slides", which runs
the `update-demo-slides` skill).

0. Start from the feature branch or `main` that has `docs/slides/`, with `npm ci` done.
1. Read what the SDK offers now: the public API reports `etc/stralfors-sdk.api.md` and
   `etc/stralfors-sdk-helpers.api.md`, `README.md` and `docs/guides/*.md`.
2. Compare with the slides. Each content slide covers one capability area: purpose, install and
   entry points, client creation, validation layers, offline rule check, server dry run, send
   outcomes, sending in code, PROD warning, Channel Lookup, Track & Trace, typed errors,
   `onEvent`, how it is built, where to read more.
3. Edit only `docs/slides/deck.md`. Restate the README and guides; do not add new claims about API
   behaviour. Bump the "Updated" date on the title slide only when a slide changed.
4. Run the checks:

   ```sh
   npm run build
   node scripts/check-doc-examples.ts docs/slides/deck.md
   npm run slides:build
   npm run slides:check
   ```

5. Open the built deck and look at every slide you changed: nothing may overflow the slide. With
   no browser available, say that this step was skipped.
6. Report each changed slide (number, heading, why) and each capability with no slide.

## Rules

- At most 15 content slides (all slides except the title and the closing slide). The deck is at
  the limit: a new capability needs a slide merged or dropped first. Decide that with the
  maintainer, and report the capability as a gap until then.
- Code in plain ` ```ts ` blocks of at most 14 lines; they are compiled against the public types by
  `npm run docs:check`, so a stale example fails CI and names its line. Use `declare const` for
  context the reader does not need.
- Example output in ` ```text ` blocks.
- Synthetic, visibly fake values only (`example.com`, `EXAMPLE-…`, `190001019999`). Never output
  from a live call. Never name employers, clients or internal systems.
- No remote images, fonts or scripts, and no emoji: the deck must render offline.
- Presenter notes are HTML comments.

## Publishing

The `slides` workflow (`.github/workflows/slides.yml`) builds and checks the deck on every push to
`main` that changes it, then deploys it to GitHub Pages. A failed build never deploys, so the last
good deck stays online. It can also be started by hand from the Actions tab.

After each release (a `v*` tag), the `slides-refresh` workflow runs Claude with the update procedure
above, checks the result and opens a pull request that changes only `docs/slides/deck.md`. Review it
and merge: the merge redeploys the deck. It needs the repository secret `ANTHROPIC_API_KEY`, and
Settings → Actions → General must allow workflows to create pull requests. Pull requests opened this
way do not start CI; the same checks run inside the workflow. It can also be started by hand.

One-time setup by a maintainer: GitHub Pages needs a public repository (or a paid plan), and a
Pages site is public either way. Then set **Settings → Pages → Source** to **GitHub Actions**.
