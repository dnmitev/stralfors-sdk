// Deck checker (FR-004, FR-012, data-model Deck.Rules and Slide.Code example). Spawns the script
// like doc-examples.test.ts does; the source checks need no build.
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const CHECKER = 'scripts/check-slides.ts';
const DIR = 'test/fixtures/slides';
const OK = `${DIR}/ok.md`;
const TOO_MANY = `${DIR}/too-many.md`;
const AT_LIMIT = `${DIR}/at-limit.md`;
const LONG_SNIPPET = `${DIR}/long-snippet.md`;
const REMOTE = `${DIR}/remote.html`;

const check = (...files: string[]) => {
  const r = spawnSync(process.execPath, [CHECKER, ...files], { encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, stdout: r.stdout, output: `${r.stdout}${r.stderr}` };
};

describe('slides checker', () => {
  it('FR-004: a deck within the limits -> exit 0 and the summary line', () => {
    const { code, stdout } = check(OK);
    expect(code).toBe(0);
    expect(stdout).toContain('slides: 3 content slide(s), 0 finding(s)');
  });

  it('FR-004: exactly 25 content slides -> exit 0', () => {
    const { code, stdout } = check(AT_LIMIT);
    expect(code).toBe(0);
    expect(stdout).toContain('slides: 25 content slide(s), 0 finding(s)');
  });

  it('FR-004: 26 content slides -> exit 1 naming 26 and the limit 25', () => {
    const { code, output } = check(TOO_MANY);
    expect(code).toBe(1);
    expect(output).toContain(`${TOO_MANY}: 26 content slides, limit 25`);
  });

  it('FR-004: a 15-line ts block -> exit 1 naming file:fence line and 15 lines', () => {
    const { code, output } = check(LONG_SNIPPET);
    expect(code).toBe(1);
    expect(output).toContain(`${LONG_SNIPPET}:11: ts block has 15 lines, limit 14`);
  });

  it('FR-012: remote references -> exit 1 naming hosts only, not full URLs', () => {
    const { code, output } = check(OK, REMOTE);
    expect(code).toBe(1);
    expect(output).toContain('cdn.example.com');
    expect(output).toContain('fonts.example.net');
    expect(output).not.toContain('/a.png');
    expect(output).not.toContain('/f.woff2');
  });

  it('FR-012: xmlns namespace, comment URL and data: image are not findings', () => {
    const { output } = check(OK, REMOTE);
    expect(output).toContain('cdn.example.com'); // the checker ran and reported the real findings
    expect(output).not.toContain('www.w3.org');
    expect(output).not.toContain('unpkg.com');
    expect(output).not.toContain('data:');
  });
});
