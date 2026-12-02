// Pack check (constitution I, SC-010): the tarball holds only the allowlist, and publint and
// @arethetypeswrong/cli accept it. Expects `npm run build` to have run.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ALLOWED = [/^dist\/[^/]+\.(?:mjs|cjs|d\.mts|d\.cts)$/, /^(?:package\.json|LICENSE|README\.md|CHANGELOG\.md)$/];

const run = (cmd: string, args: string[]): string =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

const [packed] = JSON.parse(run('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'])) as [
  { files: { path: string }[] },
];
const extra = packed.files.map((f) => f.path).filter((p) => !ALLOWED.some((re) => re.test(p)));
if (extra.length > 0) {
  console.error(`pack:check: files outside the allowlist:\n  ${extra.join('\n  ')}`);
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), 'stralfors-sdk-pack-'));
try {
  const [tarball] = JSON.parse(
    run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', dir]),
  ) as [{ filename: string }];
  const tgz = join(dir, tarball.filename);
  execFileSync('npx', ['publint', 'run', tgz, '--strict'], { stdio: 'inherit' });
  execFileSync('npx', ['attw', tgz, '--profile', 'node16'], { stdio: 'inherit' });
} catch {
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
