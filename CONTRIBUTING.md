# Contributing

This is an unofficial SDK, not affiliated with or endorsed by PostNord Strålfors. Everything in this
repository is public: use synthetic data only and never commit credentials, certificates, vendor
OpenAPI specifications or payloads from live calls.

## Setup

```sh
npm ci
sh scripts/setup-hooks.sh   # gitleaks on staged changes, commit role check
```

Requires Node.js 24 or later and [gitleaks](https://github.com/gitleaks/gitleaks) on `PATH`.

## Gates

Every pull request must pass: `lint`, `typecheck`, `test`, `test:types`, `test:property`, `build`,
`api:check`, `pack:check`, `type-coverage`, `docs:check`, `safety` and `test:consumers`
(`npm run <name>`). After an intended public API change, run `npm run api:update` and commit the
report in `etc/`. Every user-visible change needs a Changeset (`npx changeset`).

## Workflow: four roles per delivery phase

Each phase is built by four roles with separate contexts. The role that writes a test never
writes the code that makes it pass.

1. **Test writer** writes failing tests under `test/**` only and commits
   `test(phase-NN): …` with the red run summarised.
2. **Implementer** makes those tests pass by changing `src/**` (and the phase's `docs/**`) only,
   never a test, and commits `feat(phase-NN): …` with the green run summarised. A test that looks
   wrong goes back to the test writer.
3. **Auditor** checks traceability, TDD evidence, role separation, gates and the constitution,
   and records a verdict (GO, ATTENTION or NO-GO) in `specs/<feature>/audits/phase-NN.md`.
4. **ADR writer** records the phase's decisions in `docs/adr/` and updates `docs/diagrams/`.

The commit-msg hook and CI reject a `feat(phase-…)` commit that touches `test/**` and a
`test(phase-…)` commit that touches `src/**` (`scripts/check-commit-roles.ts`).

## Releasing

1. Merge a release PR from a `release-*` branch that ran `npx changeset version` (bumps
   `package.json`, writes `CHANGELOG.md`) and synced `package-lock.json`.
2. Tag the merge on `main` with the new version and push the tag:

   ```bash
   git tag v0.1.0 && git push origin v0.1.0
   ```

3. `.github/workflows/release.yml` checks that the tag matches `package.json`, runs the tests,
   build and pack check, and publishes with npm trusted publishing. No npm token is stored.

4. Optional, after a release: refresh the demo deck locally. A person or an agent runs the
   `update-demo-slides` skill (or the procedure in `docs/slides/README.md`) on a branch from `main`,
   checks the result and opens a pull request that changes only `docs/slides/deck.md`, with an empty
   changeset. Merging it redeploys the deck. Nothing runs this in CI.

One-time setup: the first version is published by hand (`npm login`, then `npm publish --access
public`), because npm configures a trusted publisher per existing package. Then, on npmjs.com,
add a trusted publisher for this repository, workflow `release.yml` and environment `npm`.
