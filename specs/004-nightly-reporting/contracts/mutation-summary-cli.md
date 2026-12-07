# Contract: `scripts/mutation-summary.ts`

```
node scripts/mutation-summary.ts [--report reports/mutation/mutation.json] [--break 80] [--top 10]
```

- Reads the JSON report, writes Markdown to stdout. Never writes files itself.
- Exit 0 always when the report parses (verdict is text, not exit code; the Stryker step owns failure).
- Missing/unparseable report: prints `## Mutation run: no report produced` with a pointer to the
  job log, exit 0, so the `always()` step cannot mask the real failure.
- Pure export `render(report, { breakAt, top }): string`; `renderFile(path, opts)` adds the missing/unparseable fallback. `--break` defaults to `thresholds.break` in `stryker.config.json`.
- The workflow redirects stdout to `$RUNNER_TEMP/summary.md` (reused by the issue step).

## Workflow contract (`nightly.yml`, mutation job)

| Step | Condition | Effect |
|---|---|---|
| `npm run mutation` | — | produces `reports/mutation/{mutation.json,mutation.html}` |
| Summary | `always()` | `npm run --silent mutation:summary > "$RUNNER_TEMP/summary.md"`, then appended to `$GITHUB_STEP_SUMMARY` |
| Upload artifact `mutation-report` | `always()` | html+json, retention 14 days |
| Issue | `failure()` | open issue label `nightly`, or comment on the open one; body = summary regenerated with `--top 5`, capped at 60,000 bytes (GitHub's issue limit is 65,536 characters), plus the run URL |
