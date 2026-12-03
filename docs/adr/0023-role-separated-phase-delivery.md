# 0023. Role-separated phase delivery with independent audit
Status: Accepted   Date: 2026-12-02

Context: Test-first only works when tests are not shaped by the code they test (constitution V).

Decision: Each delivery phase uses four roles with separate contexts: test writer (`test/**`,
commits failing tests), implementer (`src/**`, `docs/**`, tests read-only), auditor (writes
`audits/phase-NN.md` with GO, ATTENTION or NO-GO and a confidence score), ADR writer
(`docs/adr/**`, `docs/diagrams/**`). A commit check rejects `feat(phase-…)` commits touching
`test/**` and `test(phase-…)` commits touching `src/**`. A phase merges only with GO or an
accepted ATTENTION.

Consequences: TDD evidence and role separation are checkable from history. More hand-offs per
phase; briefs and receipts are kept terse.

Alternatives: One agent writes tests and code: tests follow the implementation.

Amendment (phase 11, T127, T133): the commit check covers `feat`, `fix` and `test` subjects with
any scope or none (commit 3f3d57d). Agent tools cannot limit Write or Edit to paths, so role
separation relies on that check and on the auditor. plan.md states this (commit b25be8a).

Links: constitution V, Development Workflow; plan Implementation workflow;
diagrams/phase-workflow.md; commits 824b155, e326bb6, 3b3dcc6.
