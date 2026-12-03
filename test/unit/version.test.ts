// VERSION is taken from package.json at build time (contracts/public-api.md), in both builds.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

beforeAll(() => {
  if (!existsSync('dist/index.mjs') || !existsSync('dist/index.cjs')) spawnSync('npm', ['run', 'build'], { stdio: 'ignore', timeout: 120_000 });
}, 130_000);

describe('VERSION (contracts/public-api.md)', () => {
  it('FR-032: the ESM build exports the package.json version', async () => {
    const esm = (await import(resolve('dist/index.mjs'))) as { VERSION: unknown };
    expect(esm.VERSION).toBe(pkg.version);
  });

  it('FR-032: the CommonJS build exports the package.json version', () => {
    const cjs = createRequire(import.meta.url)(resolve('dist/index.cjs')) as { VERSION: unknown };
    expect(cjs.VERSION).toBe(pkg.version);
  });
});
