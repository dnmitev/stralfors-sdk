# Quickstart: validate nightly reporting

## Locally (no network)
1. `npm test -- mutation-summary` : unit test renders the synthetic fixture; asserts verdict,
   file ordering, survivor cap and "+N more", and the no-report fallback.
2. `npx stryker run --mutate src/errors/map.ts` then `node scripts/mutation-summary.ts` : prints a
   readable summary for one file (see [contract](contracts/mutation-summary-cli.md)).
3. `npm run lint && npm run typecheck && npm run safety && npm run docs:check`.

## In GitHub
1. Push the branch, run `gh workflow run nightly.yml --ref 004-nightly-reporting`.
2. Open the run: the summary shows verdict, per-file table, collapsible survivors; the
   `mutation-report` artifact holds the HTML report; the log is a fraction of its former size.
3. Failure path: temporarily set `thresholds.break` to 99 on the branch, rerun, confirm exactly one
   `nightly` issue; rerun and confirm a comment rather than a second issue; revert the threshold.
   (The threshold must not be lowered on main, per constitution V; raising it temporarily is fine.)
