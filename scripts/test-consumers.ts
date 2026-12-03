// Consumer matrix (FR-041 a): packs the package, installs the tarball into temporary copies of
// test/consumers/{esm,cjs} and runs them. With TS_VERSION set (for example 6.0, 6 or 7) each
// copy is also type-checked (checkJs) against the published declarations with that compiler, with
// declaration files checked too (no skipLibCheck) so a broken dist/*.d.*ts fails here.
// Expects `npm run build` to have run. Each consumer talks to a local mTLS server built from a
// throwaway PKI passed as JSON in STRALFORS_CONSUMER_PKI.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatePki } from '../test/helpers/pki.ts';

const tsVersion = process.env['TS_VERSION'];
const run = (cwd: string, cmd: string, args: string[]): string =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

const work = mkdtempSync(join(tmpdir(), 'stralfors-sdk-consumers-'));
const pki = generatePki();
try {
  process.env['STRALFORS_CONSUMER_PKI'] = JSON.stringify({
    ca: pki.ca,
    server: { cert: pki.server.cert, key: pki.server.key },
    client: { cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
  });
  const [packed] = JSON.parse(
    run('.', 'npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', work]),
  ) as [{ filename: string }];
  const tgz = join(work, packed.filename);

  for (const [name, entry] of [['esm', 'index.mjs'], ['cjs', 'index.cjs']] as const) {
    const dir = join(work, name);
    cpSync(join('test', 'consumers', name), dir, { recursive: true });
    const deps = [tgz];
    if (tsVersion !== undefined) deps.push(`typescript@${tsVersion}`, '@types/node@24');
    run(dir, 'npm', ['install', '--no-save', '--no-package-lock', '--no-audit', '--no-fund', ...deps]);
    process.stdout.write(`${name}: ${run(dir, 'npm', ['start', '--silent'])}`);
    if (tsVersion !== undefined) {
      run(dir, 'npx', [
        'tsc', '--noEmit', '--allowJs', '--checkJs', '--strict',
        '--module', 'nodenext', '--moduleResolution', 'nodenext', '--target', 'es2023',
        '--types', 'node', entry,
      ]);
      console.log(`${name}: type-check ok with TypeScript ${run(dir, 'npx', ['tsc', '-v']).trim()}`);
    }
  }
} catch (error) {
  // Report the failing step: without this a CI failure shows only "exit code 1".
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  pki.cleanup();
  rmSync(work, { recursive: true, force: true });
}
