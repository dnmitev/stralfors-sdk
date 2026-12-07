# Data Model

## MutationReport (input, Stryker JSON; only fields used)
- `thresholds: { high:number, low:number }` (the break threshold is read from `stryker.config.json`; `--break` overrides it)
- `files: Record<path, { mutants: Mutant[] }>`

## Mutant
- `mutatorName: string`
- `replacement?: string`
- `status: 'Killed'|'Survived'|'NoCoverage'|'Timeout'|'CompileError'|'RuntimeError'|'Ignored'`
- `location.start.line: number`

## Derived
- **FileScore**: `path`, `killed` (Killed+Timeout), `survived`, `noCoverage`, `score = killed / (killed+survived+noCoverage) * 100`
- **Total score**: same formula over all files (matches Stryker's "total", ignoring errors/ignored).
- **Verdict**: `FAIL` if total < break, else `PASS`.

## Rendered summary (output)
Markdown: header, counts line, file table (score ascending), per-file `<details>` of non-killed
mutants (line asc, top N), "+M more" tail. Truncated to stay under 900 KiB.
