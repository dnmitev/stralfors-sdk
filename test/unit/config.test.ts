import { afterEach, describe, expect, it } from 'vitest';
import { resolveOptions } from '../../src/config.ts';
import { BASE_URLS, ENDPOINTS } from '../../src/index.js';
import { narrow } from '../helpers/kinds.ts';

// Credentials are validated by loadCredentials (credentials.test.ts); resolveOptions checks the rest.
const base = { environment: 'test' as const };
const configError = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return narrow(e, 'config');
  }
  throw new Error('expected a config error');
};

describe('resolveOptions', () => {
  const versions = Object.getOwnPropertyDescriptor(process, 'versions')!;
  afterEach(() => Object.defineProperty(process, 'versions', versions));

  it('FR-035: BASE_URLS exports distinct https base URLs for test and prod', () => {
    expect(new URL(BASE_URLS.test).protocol).toBe('https:');
    expect(new URL(BASE_URLS.prod).protocol).toBe('https:');
    expect(BASE_URLS.test).not.toBe(BASE_URLS.prod);
  });

  it('FR-035: ENDPOINTS exports the token path', () => {
    expect(ENDPOINTS.token).toBe('/v1/oidc/token');
  });

  it.each(['test', 'prod'] as const)('FR-035: ClientOptions.environment %s picks its base URL', (environment) => {
    expect(resolveOptions({ environment }).baseUrl).toBe(BASE_URLS[environment]);
  });

  it('FR-001: unknown ClientOptions.environment -> config naming environment', () => {
    expect(configError(() => resolveOptions({ environment: 'staging' as 'test' })).field).toBe('environment');
  });

  it('FR-035: ClientOptions.baseUrl https override is used', () => {
    expect(resolveOptions({ ...base, baseUrl: 'https://api.example.com' }).baseUrl).toBe('https://api.example.com');
  });

  it.each(['http://api.example.com', 'ftp://api.example.com', 'not a url'])('FR-035: non-https ClientOptions.baseUrl %s -> config naming baseUrl', (baseUrl) => {
    expect(configError(() => resolveOptions({ ...base, baseUrl })).field).toBe('baseUrl');
  });

  it('FR-039: ClientOptions.timeoutMs defaults to 30 000 ms', () => {
    expect(resolveOptions(base).timeoutMs).toBe(30_000);
  });

  it('FR-039: ClientOptions.maxBodyBytes defaults to 4 MB', () => {
    expect(resolveOptions(base).maxBodyBytes).toBe(4_194_304);
  });

  it('FR-039: explicit ClientOptions.timeoutMs and maxBodyBytes are used', () => {
    const o = resolveOptions({ ...base, timeoutMs: 5_000, maxBodyBytes: 1_024 });
    expect({ timeoutMs: o.timeoutMs, maxBodyBytes: o.maxBodyBytes }).toEqual({ timeoutMs: 5_000, maxBodyBytes: 1_024 });
  });

  it.each([
    ['timeoutMs', 0],
    ['timeoutMs', -1],
    ['timeoutMs', Number.NaN],
    ['maxBodyBytes', 0],
    ['maxBodyBytes', Number.POSITIVE_INFINITY],
    ['maxRequestBytes', 0],
  ] as const)('FR-039: ClientOptions.%s = %s -> config naming it', (field, value) => {
    expect(configError(() => resolveOptions({ ...base, [field]: value })).field).toBe(field);
  });

  it('FR-042: ClientOptions.maxRequestBytes is off by default', () => {
    expect(resolveOptions(base).maxRequestBytes).toBeUndefined();
  });

  it('FR-042: explicit ClientOptions.maxRequestBytes is used', () => {
    expect(resolveOptions({ ...base, maxRequestBytes: 2_048 }).maxRequestBytes).toBe(2_048);
  });

  it('FR-032: non-Node runtime -> config', () => {
    Object.defineProperty(process, 'versions', { value: { v8: '12.0' }, configurable: true });
    expect(configError(() => resolveOptions(base)).kind).toBe('config');
  });

  it('FR-032: Node.js older than 24 -> config', () => {
    Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '22.11.0' }, configurable: true });
    expect(configError(() => resolveOptions(base)).kind).toBe('config');
  });
});
