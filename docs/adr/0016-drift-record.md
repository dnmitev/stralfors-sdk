# 0016. Record vendor drift as generic facts in one file
Status: Accepted   Date: 2026-12-02

Context: The SDK's main value over the public docs is knowing where the API differs from them
(FR-040, constitution IV and VII). The record must stay publishable.

Decision: `docs/drift.md` holds one entry per difference with a stable id `D-<AREA>-<NAME>`
and fields: documented, observed, SDK handling, tests. Code and tests cite ids in comments and test
names. Entries hold no correspondence, ticket numbers, client identity or setup-specific facts.

Consequences: One scannable list, versioned with the code; record and code change together.

Alternatives: One file per entry: harder to scan. Issues: not versioned with the code.

Links: research R13; FR-040; constitution IV, VII.
