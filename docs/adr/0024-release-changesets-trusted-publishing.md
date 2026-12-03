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

Links: constitution VI; research R12.
