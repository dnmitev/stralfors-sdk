# Phase delivery workflow

Status: **implemented**: the process used for phases 01 to 10. Draws process, not code.

Shows: how one delivery phase moves from tests to audit to recorded decisions, and where it
stops on a failing verdict.

Covers: constitution V and Development Workflow; ADR 0023.

Drawn from: `specs/001-sdk-core/plan.md` (Implementation workflow), `.claude/agents/*.md`,
`scripts/check-commit-roles.ts`.

```mermaid
flowchart TD
  brief["Orchestrator brief<br/>phase, task ids, spec ids, files"]
  tw["Test writer<br/>writes test/** only<br/>commit test(phase-NN)"]
  red{"Red run fails for<br/>the asserted behaviour?"}
  impl["Implementer<br/>writes src/**, docs/**; tests read-only<br/>commit feat(phase-NN)"]
  wrong["Test looks wrong:<br/>implementer stops and reports"]
  green{"Green run and<br/>phase gates pass?"}
  audit["Auditor<br/>writes audits/phase-NN.md<br/>verdict + confidence"]
  verdict{"Verdict"}
  fix["Fix items routed<br/>to owner role"]
  adr["ADR writer<br/>docs/adr/**, docs/diagrams/**<br/>commit docs(adr)"]
  next(["Next phase"])
  hook["Commit check:<br/>feat and fix must not touch test/**<br/>test must not touch src/**<br/>any scope or none"]

  brief --> tw --> red
  red -- no --> tw
  red -- yes --> impl
  impl --> green
  impl -.-> wrong -.-> tw
  green -- no --> impl
  green -- yes --> audit --> verdict
  verdict -- GO --> adr
  verdict -- "ATTENTION accepted<br/>in writing" --> adr
  verdict -- NO-GO --> fix --> tw
  adr --> next
  hook -.guards.-> tw
  hook -.guards.-> impl
```

Rich view: [phase-workflow.html](phase-workflow.html) (Archify 3.2.0, Apache-2.0; candidate in [phase-workflow.archify.json](phase-workflow.archify.json)). Regenerated in phase 10; automated checks passed, not visually reviewed. The Mermaid above is the source of truth.
