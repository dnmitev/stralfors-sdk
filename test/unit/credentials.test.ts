import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadCredentials } from '../../src/credentials.ts';
import { narrow } from '../helpers/kinds.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';

let pki: Pki;
beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());

const ids = () => ({ clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}` });
const good = () => ({ ...ids(), cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase });
const configError = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return narrow(e, 'config');
  }
  throw new Error('expected a config error');
};
const pemText = (v: unknown) => Buffer.from(v as string | Uint8Array).toString('utf8');

describe('loadCredentials', () => {
  it('FR-001: Credentials.cert and Credentials.key accepted as file paths', () => {
    const c = loadCredentials({ ...good(), cert: { path: pki.client.certPath }, key: { path: pki.client.keyPath } });
    expect(pemText(c.cert)).toContain('BEGIN CERTIFICATE');
    expect(pemText(c.key)).toContain('PRIVATE KEY');
  });

  it('FR-001: Credentials.cert and Credentials.key accepted as PEM text', () => {
    const c = loadCredentials(good());
    expect(pemText(c.cert)).toContain('BEGIN CERTIFICATE');
    expect(pemText(c.key)).toContain('PRIVATE KEY');
  });

  it('FR-001: Credentials.cert and Credentials.key accepted as bytes', () => {
    const c = loadCredentials({ ...good(), cert: new TextEncoder().encode(pki.client.cert), key: new TextEncoder().encode(pki.client.key) });
    expect(pemText(c.cert)).toContain('BEGIN CERTIFICATE');
  });

  it('FR-001: Credentials.clientId and Credentials.clientSecret are kept', () => {
    const creds = good();
    const c = loadCredentials(creds);
    expect({ clientId: c.clientId, clientSecret: c.clientSecret }).toEqual({ clientId: creds.clientId, clientSecret: creds.clientSecret });
  });

  it('FR-001: unreadable Credentials.cert path -> config naming credentials.cert', () => {
    const e = configError(() => loadCredentials({ ...good(), cert: { path: join(pki.dir, 'missing.pem') } }));
    expect(e.field).toBe('credentials.cert');
  });

  it('FR-001: unreadable Credentials.key path -> config naming credentials.key', () => {
    const e = configError(() => loadCredentials({ ...good(), key: { path: join(pki.dir, 'missing.key') } }));
    expect(e.field).toBe('credentials.key');
  });

  it('FR-001: Credentials.cert that is not a certificate -> config', () => {
    const e = configError(() => loadCredentials({ ...good(), cert: 'not a certificate' }));
    expect(e.field).toBe('credentials.cert');
  });

  it('FR-001: wrong Credentials.passphrase -> config naming credentials.passphrase', () => {
    const e = configError(() => loadCredentials({ ...good(), passphrase: 'wrong-passphrase' }));
    expect(e.field).toBe('credentials.passphrase');
  });

  it('FR-001: wrong passphrase error does not reveal passphrase or secret', () => {
    const creds = { ...good(), passphrase: `wrong-${randomUUID()}` };
    const e = configError(() => loadCredentials(creds));
    const out = e.message + JSON.stringify(e) + inspect(e);
    expect(out).not.toContain(creds.passphrase);
    expect(out).not.toContain(creds.clientSecret);
  });

  it('FR-001: key that does not match the certificate -> config naming credentials.key', () => {
    const e = configError(() => loadCredentials({ ...good(), key: pki.foreignClient.key }));
    expect(e.field).toBe('credentials.key');
  });

  it('FR-001: expired Credentials.cert -> config naming credentials.cert', () => {
    const e = configError(() =>
      loadCredentials({ ...good(), cert: pki.expiredClient.cert, key: pki.expiredClient.key, passphrase: pki.expiredClient.passphrase }),
    );
    expect(e.field).toBe('credentials.cert');
  });

  it.each(['clientId', 'clientSecret'] as const)('FR-001: empty Credentials.%s -> config naming it', (field) => {
    const e = configError(() => loadCredentials({ ...good(), [field]: '' }));
    expect(e.field).toBe(`credentials.${field}`);
  });
});
