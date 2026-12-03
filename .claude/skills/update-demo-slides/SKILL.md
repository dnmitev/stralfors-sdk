---
name: update-demo-slides
description: Refresh the SDK demo deck (docs/slides/deck.md) so it matches the current public API and guides, then check and report what changed. Use when asked to update, refresh or check the demo slides or presentation.
---

# Update the demo slides

Follow `docs/slides/README.md`, section "Update procedure", step by step. It is the single source
of the procedure; this skill only adds rules for the assistant.

## Rules

- Edit only `docs/slides/deck.md`. If another file looks wrong, say so in the report instead.
- Sources are the public API reports in `etc/`, `README.md` and `docs/guides/`. Never use output
  from live API calls, private notes or anything outside this repository.
- Keep the limits in the README "Rules" section. If a new capability does not fit within 15
  content slides, report it as a gap rather than adding a slide past the limit.
- Run every check in step 4. When the doc example check fails, fix the slide's example, not the
  checker.
- Do not merge or drop slides to make room on your own: list the candidates in the report.
- Look at each changed slide in the built deck (`reports/slides/index.html`) for overflow.

## Report

End with:

- Changed slides: number, heading, and why (which export or guide change it follows).
- Gaps: capabilities in the sources with no slide.
- Check results: the last line of each check.
