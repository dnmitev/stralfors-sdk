# Contract: deck source format and update skill

## Deck source (`docs/slides/deck.md`)

- Marp Markdown: front matter with `marp: true`; slides separated by `---`.
- Code to compile: fenced ` ```ts `. Plain ` ```ts ` only (no line-highlight suffixes), because the
  example checker matches the language word exactly.
- Output samples: fenced ` ```text `; synthetic, visibly fake values (`example.com`, `EXAMPLE-…`,
  generated UUIDs).
- Presenter notes: HTML comments `<!-- ... -->` that are not Marp directives.
- No remote images, fonts or scripts; no emoji (they would load as remote images unless disabled).

## Skill (`.claude/skills/update-demo-slides/SKILL.md`)

- Front matter: `name: update-demo-slides`, `description:` saying it refreshes the SDK demo deck
  from the current public API and guides.
- Body: "Follow `docs/slides/README.md` § Update procedure", plus the assistant-only rules: edit
  only `docs/slides/deck.md`; never use live call output or private sources; finish with a report
  listing changed slides (number and heading, why) and uncovered capabilities.
- Inputs it reads: `etc/*.api.md`, `README.md`, `docs/guides/*.md`, `docs/slides/deck.md`.
- Checks it runs: `npm run build`, `npm run docs:check`, `npm run slides:build`,
  `npm run slides:check`.

## Human guide (`docs/slides/README.md`)

Sections: Build and present; Update procedure (numbered steps above, shared with the skill);
Publishing (Pages, repository visibility dependency); Rules (slide budget, snippet length,
synthetic data).
