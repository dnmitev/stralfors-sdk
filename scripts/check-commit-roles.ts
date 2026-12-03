// Role separation (plan "Implementation workflow"): `feat` and `fix` commits must not touch
// test/**, and a `test` commit must not touch src/**. The scope is optional and free-form:
// `fix:`, `test:`, `fix(ci):` and `feat(phase-11):` are all checked.
//   commit-msg hook: node scripts/check-commit-roles.ts <message-file>   (checks staged files)
//   CI:              node scripts/check-commit-roles.ts --range <base>..<head>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args: string[]): string[] =>
  execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);

const FORBIDDEN: Record<string, string> = { feat: 'test/', fix: 'test/', test: 'src/' };

function violation(subject: string, files: string[]): string | undefined {
  const role = /^(feat|fix|test)(\([^)]*\))?!?:/.exec(subject)?.[1];
  const prefix = role === undefined ? undefined : FORBIDDEN[role];
  if (prefix === undefined) return undefined;
  const bad = files.filter((f) => f.startsWith(prefix));
  return bad.length === 0 ? undefined : `"${subject}" touches ${prefix}**:\n  ${bad.join('\n  ')}`;
}

const [first, second] = process.argv.slice(2);
const errors: string[] = [];
if (first === '--range' && second !== undefined) {
  for (const sha of git('rev-list', '--no-merges', second)) {
    const [subject = ''] = git('log', '-1', '--format=%s', sha);
    const v = violation(subject, git('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha));
    if (v !== undefined) errors.push(`${sha.slice(0, 7)} ${v}`);
  }
} else if (first !== undefined) {
  const subject = readFileSync(first, 'utf8').split('\n')[0] ?? '';
  const v = violation(subject, git('diff', '--cached', '--name-only'));
  if (v !== undefined) errors.push(v);
} else {
  console.error('usage: check-commit-roles.ts <message-file> | --range <base>..<head>');
  process.exit(2);
}

if (errors.length > 0) {
  console.error(`commit-roles: role separation violated:\n${errors.join('\n')}`);
  process.exit(1);
}
