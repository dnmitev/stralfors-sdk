# 0024. Semver releases with Changesets and trusted publishing
Status: Accepted   Date: 2026-12-02

Context: Consumers pin and upgrade on their own schedule and must trust that the package was
built from this repository (constitution VI).

Decision: Semantic Versioning; while `0.x`, a breaking change is a minor bump marked breaking.
Every user-visible change carries a Changesets entry. Publishing happens only from CI on a release
tag via npm trusted publishing with provenance, under a scoped name, Apache-2.0, described as
unofficial. Prereleases go to `next`.

Consequences: No long-lived publish token. Error kinds are versioned like exports (ADR 0011).

Alternatives: semantic-release: less review control. Manual publishing: no provenance.

Amendment (2026-12-03): implemented as `.github/workflows/release.yml`, triggered by a pushed
`v<version>` tag that must match `package.json`. It reruns tests, build and pack check, then
publishes through npm trusted publishing (OIDC, `id-token: write`, GitHub environment `npm`). The
first version is published by hand, because npm attaches a trusted publisher to an existing
package. npm only attaches provenance when the source repository is public. Versioning stays a
reviewed `release-*` PR running `changeset version`; the changesets bot is not used.

Amendment (phase 11): the release workflow runs the full CI gate set plus mutation testing
(break threshold 80) before publishing. A version with a prerelease part publishes with
`--tag next` (commit 4c09809).

Accepted exception (phase 11, T135): version 0.1.0 was published by hand from a maintainer machine,
before the tag-triggered workflow existed (commit 00a04b7 added it; 0.1.0 was released in PR #3,
the workflow in PR #4). Version 0.1.1 was the first CI publish. This is a one-time exception to
constitution VI, which is not amended. It cannot recur: every later version goes through the
workflow.

Links: constitution VI; research R12; CHANGELOG 0.1.0, 0.1.1; commits 4c09809, 00a04b7, 7302bd9, ed3e254.
