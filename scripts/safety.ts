// Safety scan (constitution I, SC-009):
// 1. gitleaks over the git history (staged changes are scanned by the pre-commit hook);
// 2. a denylist of private identifier patterns from the untracked local file
//    `.safety-denylist` (one extended regex per line, `#` comments), skipped when absent;
// 3. no vendor OpenAPI document is tracked (specs-vendor/ or any JSON with an openapi/swagger key).
// Findings print file names only, never the matched text.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const DENYLIST = '.safety-denylist';
let failed = false;
const fail = (msg: string): void => {
  console.error(`safety: ${msg}`);
  failed = true;
};

const leaks = spawnSync('gitleaks', ['git', '--no-banner', '--redact', '-c', '.gitleaks.toml'], {
  stdio: 'inherit',
});
if (leaks.error) fail(`gitleaks not runnable (${leaks.error.message})`);
else if (leaks.status !== 0) fail('gitleaks reported findings');

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
if (tracked.includes(DENYLIST)) fail(`${DENYLIST} is tracked; it must stay local`);

if (existsSync(DENYLIST)) {
  const patterns = readFileSync(DENYLIST, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'));
  if (patterns.length > 0) {
    const args = ['grep', '-l', '-I', '-i', '-E', ...patterns.flatMap((p) => ['-e', p])];
    const hit = spawnSync('git', args, { encoding: 'utf8' });
    if (hit.status === 0) fail(`denylisted identifier in:\n  ${hit.stdout.trim().split('\n').join('\n  ')}`);
    else if (hit.status !== 1) fail('denylist scan failed (check the patterns)');
  }
}

for (const file of tracked) {
  if (file.startsWith('specs-vendor/')) fail(`vendor spec directory tracked: ${file}`);
  else if (file.endsWith('.json') && existsSync(file)) {
    try {
      const doc: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (doc !== null && typeof doc === 'object' && ('openapi' in doc || 'swagger' in doc)) {
        fail(`OpenAPI document tracked: ${file}`);
      }
    } catch {
      // Not plain JSON (for example JSONC); cannot be an OpenAPI document served by the portal.
    }
  }
}

if (failed) process.exit(1);
console.log('safety: ok');
