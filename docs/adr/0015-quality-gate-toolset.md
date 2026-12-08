# 0015. Quality gate toolset
Status: Accepted   Date: 2026-12-02

Context: Constitution II, V and VI require measured typings, mutation testing, package checks and
secret scanning.

Decision: Vitest (unit and typecheck) with V8 coverage; Stryker on core logic (break threshold 80,
nightly and pre-release); API Extractor report in `etc/`; `@arethetypeswrong/cli` and
`publint` on the packed tarball; `type-coverage --strict --at-least 99` and 100 % on root exports;
`npm pack --dry-run` allowlist check; gitleaks; a denylist check for private identifiers;
Changesets; oxlint.

Consequences: Every public change is visible in review. More CI time; mutation runs are kept off
pull requests.

Amendment: Stryker runs in incremental mode and reuses earlier results; the nightly job caches
them, the release job does not, so a release still runs every mutant. Static mutants stay in:
`ignoreStatic` was tried and rejected, because mutants in module-level tables also have per-test
coverage, run without the module being reloaded and show as false survivors. Stryker uses
`vitest.stryker.config.ts`, which leaves out tests that never load `src/` (built output, scripts,
docs). The break threshold is unchanged.

Alternatives: ESLint: slower, more config. semantic-release: less review control than Changesets.

Links: research R12; constitution II, V, VI.
