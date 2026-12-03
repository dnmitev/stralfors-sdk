import { describe, expect, it } from 'vitest';
import { VERSION } from '../../src/index.js';

// Semantic Versioning 2.0.0 (core, optional pre-release and build metadata).
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

describe('package root', () => {
  it('SC-010: package root exports VERSION as a semver string', () => {
    expect(typeof VERSION).toBe('string');
    expect(VERSION).toMatch(SEMVER);
  });
});
