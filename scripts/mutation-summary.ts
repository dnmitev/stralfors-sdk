// Mutation run summary: renders a Stryker JSON report as Markdown (specs/004 contract).
// Usage: node scripts/mutation-summary.ts [--report reports/mutation/mutation.json] [--break 80] [--top 10]
// Writes Markdown to stdout, exit 0 always; the Stryker step owns failure.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

type Mutant = {
  mutatorName?: string;
  replacement?: string;
  status?: string;
  location?: { start?: { line?: number } };
};
export type MutationReport = { files?: Record<string, { mutants?: Mutant[] }> };
export type Options = { breakAt: number; top: number };

// GitHub rejects step summaries and issue bodies above 1 MiB; stay below with margin.
const MAX_BYTES = 850 * 1024;
const MAX_REPLACEMENT = 200;

const pct = (killed: number, total: number): number => (total === 0 ? 100 : (killed / total) * 100);

const clean = (s: string): string => {
  const t = s.replace(/\s+/g, ' ');
  return (t.length > MAX_REPLACEMENT ? `${t.slice(0, MAX_REPLACEMENT)}…` : t)
    .replace(/[`|\\]/g, '\\$&')
    .replace(/</g, '&lt;');
};

const list = (title: string, ms: Mutant[], top: number): string[] => {
  if (ms.length === 0) return [];
  const sorted = ms.toSorted((a, b) => (a.location?.start?.line ?? 0) - (b.location?.start?.line ?? 0));
  const out = ['', `**${title}**`, ''];
  for (const m of sorted.slice(0, top)) {
    out.push(`- ${m.location?.start?.line ?? '?'} · ${m.mutatorName ?? '?'} · ${clean(m.replacement ?? '')}`);
  }
  if (sorted.length > top) out.push(`- +${sorted.length - top} more`);
  return out;
};

export function render(report: MutationReport, { breakAt, top }: Options): string {
  const rows = Object.entries(report.files ?? {}).map(([path, f]) => {
    const ms = f.mutants ?? [];
    const by = (...s: string[]) => ms.filter((m) => s.includes(m.status ?? ''));
    const survived = by('Survived');
    const noCov = by('NoCoverage');
    const killed = by('Killed', 'Timeout').length;
    return { path, survived, noCov, killed, score: pct(killed, killed + survived.length + noCov.length) };
  });
  const killed = rows.reduce((n, r) => n + r.killed, 0);
  const survived = rows.reduce((n, r) => n + r.survived.length, 0);
  const noCov = rows.reduce((n, r) => n + r.noCov.length, 0);
  const score = pct(killed, killed + survived + noCov);
  rows.sort((a, b) => a.score - b.score || a.path.localeCompare(b.path));

  const out = [
    `## Mutation run: ${score >= breakAt ? 'PASS' : 'FAIL'}`,
    '',
    `Score: ${score.toFixed(2)}% (break at ${breakAt}%)`,
    '',
    `Killed ${killed} · Survived ${survived} · No coverage ${noCov}`,
    '',
    '| File | Score | Killed | Survived | No coverage |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.path} | ${r.score.toFixed(2)}% | ${r.killed} | ${r.survived.length} | ${r.noCov.length} |`),
  ];
  for (const r of rows) {
    if (r.survived.length + r.noCov.length === 0) continue;
    out.push('', `<details><summary>${r.path}</summary>`, ...list('Survived', r.survived, top), ...list('No coverage', r.noCov, top), '', '</details>');
  }
  const text = out.join('\n') + '\n';
  if (Buffer.byteLength(text) <= MAX_BYTES) return text;
  // ponytail: cut mid-list at a line boundary; upgrade to per-file budgets if the tail matters.
  const cut = Buffer.from(text).subarray(0, MAX_BYTES).toString().replace(/\n[^\n]*$/, '');
  return `${cut}\n\n</details>\n\n_Output truncated at 850 KiB; see the mutation-report artifact for the full report._\n`;
}

export function renderFile(path: string, opts: Options): string {
  try {
    return render(JSON.parse(readFileSync(path, 'utf8')) as MutationReport, opts);
  } catch {
    return '## Mutation run: no report produced\n\nStryker wrote no readable report; see the job log for the cause.\n';
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { report: { type: 'string' }, break: { type: 'string' }, top: { type: 'string' } },
  });
  const breakAt =
    values.break !== undefined
      ? Number(values.break)
      : (JSON.parse(readFileSync('stryker.config.json', 'utf8')) as { thresholds: { break: number } }).thresholds.break;
  process.stdout.write(
    renderFile(values.report ?? 'reports/mutation/mutation.json', { breakAt, top: Number(values.top ?? 10) }),
  );
}
