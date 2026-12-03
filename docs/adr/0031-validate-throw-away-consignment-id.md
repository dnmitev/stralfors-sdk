# 0031. Validate is a dry run with a throw-away consignment id
Status: Accepted   Date: 2026-12-02

Context: The server reserves every consignment id it receives, dry runs included
(D-OMNI-DRYRUN-RESERVES-ID). A validate with the caller's id could block the real send later.
Validate must never become a real send (FR-006, FR-007).

Decision: `validate` always calls the dry-run route (`?test=true`); no option turns this off. Each
call generates a fresh random UUID as consignment id and never forwards the caller's. The id is
returned as `consignmentIdUsed`; the caller's request object is not changed. On PROD, the answer
must carry `isTest === true`; anything else throws `not_dry_run`.

Consequences: Validate and send can use the same request object safely. The validate answer refers
to a different consignment id than the later send. A missing or false `isTest` on PROD is treated
as unsafe, even if the server did run a dry run. TEST answers are not checked for `isTest`.

Alternatives: Forward the caller's id: reserves it. Derive the id from the caller's id: still
couples the two calls. Trust the route alone on PROD: no proof that nothing was sent.

Links: FR-006, FR-007; contracts/errors.md (`not_dry_run`); drift D-OMNI-DRYRUN-RESERVES-ID;
`src/omni/documents.ts`; ADR 0012; commit 00ec5d0.
