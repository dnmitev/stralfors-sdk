// Credential loading and validation at client creation (FR-001, research R3).
import { X509Certificate, createPrivateKey, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { StralforsError } from './errors/error.js';

/** PEM material: a file path, PEM text or bytes. */
export type PemSource = { /** file path, read once at client creation */ path: string } | string | Uint8Array;

/** API user credentials and the mTLS client certificate. */
export interface Credentials {
  /** OIDC client id of the API user */
  clientId: string;
  /** OIDC client secret of the API user */
  clientSecret: string;
  /** client certificate (PEM) */
  cert: PemSource;
  /** private key of `cert` (PEM), optionally encrypted */
  key: PemSource;
  /** passphrase of an encrypted `key` */
  passphrase?: string;
}

/** Validated credentials with the PEM material read into memory. */
export interface LoadedCredentials {
  clientId: string;
  clientSecret: string;
  cert: Buffer;
  key: Buffer;
  passphrase?: string;
}

const fail = (field: string): never => {
  throw new StralforsError('config', { operation: 'createClient', field });
};
const attempt = <T>(field: string, fn: () => T): T => {
  try {
    return fn();
  } catch {
    return fail(field);
  }
};
const read = (field: string, src: unknown): Buffer =>
  attempt(field, () => {
    if (typeof src === 'string' || src instanceof Uint8Array) return Buffer.from(src);
    const path = (src as { path?: unknown } | null)?.path;
    if (typeof path !== 'string') throw new TypeError();
    return readFileSync(path);
  });

/** Reads and checks credentials; every failure is a `config` error naming the field, never its value. */
export function loadCredentials(c: Credentials, operation = 'createClient'): LoadedCredentials {
  try {
    return load(c);
  } catch (e) {
    // every failure below is a `config` error; it reports the operation that supplied the credentials
    throw Object.assign(e as object, { operation });
  }
}

function load(c: Credentials): LoadedCredentials {
  for (const f of ['clientId', 'clientSecret'] as const) if (typeof c[f] !== 'string' || c[f] === '') fail(`credentials.${f}`);
  if (c.passphrase !== undefined && typeof c.passphrase !== 'string') fail('credentials.passphrase');
  const cert = read('credentials.cert', c.cert);
  const key = read('credentials.key', c.key);
  const x509 = attempt('credentials.cert', () => new X509Certificate(cert));
  if (!(x509.validToDate.getTime() > Date.now())) fail('credentials.cert');
  // An encrypted key that does not open means a wrong or missing passphrase; anything else is the key itself.
  const keyField = key.includes('ENCRYPTED') ? 'credentials.passphrase' : 'credentials.key';
  const privateKey: KeyObject = attempt(keyField, () =>
    createPrivateKey(c.passphrase === undefined ? key : { key, passphrase: c.passphrase }),
  );
  if (!x509.checkPrivateKey(privateKey)) fail('credentials.key');
  return {
    clientId: c.clientId,
    clientSecret: c.clientSecret,
    cert,
    key,
    ...(c.passphrase === undefined ? {} : { passphrase: c.passphrase }),
  };
}
