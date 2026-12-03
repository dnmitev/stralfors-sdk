// Documentation example checker (SC-011, research R17). The checker compiles every fenced `ts`
// block of the given Markdown files on its own against the built declarations, so the package
// must be built first.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const CHECKER = 'scripts/check-doc-examples.ts';
const OK = 'test/fixtures/docs/ok.md';
const BROKEN = 'test/fixtures/docs/broken.md';

const check = (...files: string[]) => {
  const r = spawnSync(process.execPath, [CHECKER, ...files], { encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, output: `${r.stdout}${r.stderr}` };
};

beforeAll(() => {
  if (!existsSync('dist/index.d.mts')) spawnSync('npm', ['run', 'build'], { stdio: 'ignore', timeout: 120_000 });
}, 130_000);

describe('docs example checker (SC-011)', () => {
  it('SC-011: every ts block in ok.md compiles -> exit code 0', () => {
    expect(check(OK)).toMatchObject({ code: 0 });
  }, 60_000);

  it('SC-011: a ts block that does not compile -> non-zero exit naming that block by file and fence line', () => {
    const { code, output } = check(BROKEN);
    expect(code).not.toBe(0);
    expect(output).toContain(`${BROKEN}:13`);
    expect(output).not.toContain(`${BROKEN}:5`);
  }, 60_000);
});
