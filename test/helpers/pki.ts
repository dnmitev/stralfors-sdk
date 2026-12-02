// Throwaway test PKI. Generated at test time with the openssl CLI (Node has no X.509 issuing API)
// into a fresh temp directory; nothing here is ever committed (research R11).
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface KeyPair {
  cert: string;
  key: string;
  certPath: string;
  keyPath: string;
}
export interface ClientPair extends KeyPair {
  passphrase: string;
}
export interface Pki {
  dir: string;
  /** CA that issued `server` and `client` */
  ca: string;
  server: KeyPair;
  /** client certificate issued by `ca`; key encrypted with `passphrase` */
  client: ClientPair;
  /** client certificate issued by an unrelated CA: the server rejects it */
  foreignClient: ClientPair;
  /** self-signed server certificate, not trusted by `ca` */
  selfSignedServer: KeyPair;
  /** client certificate issued by `ca` whose validity ended in the past */
  expiredClient: ClientPair;
  cleanup(): void;
}

const EC = ['-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256'];

export function generatePki(): Pki {
  const dir = mkdtempSync(join(tmpdir(), 'stralfors-sdk-pki-'));
  const ossl = (...args: string[]) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' });
  const read = (f: string) => readFileSync(join(dir, f), 'utf8');
  const passphrase = randomBytes(12).toString('hex');

  const makeCa = (name: string) => {
    ossl('genpkey', ...EC, '-out', `${name}.key`);
    ossl(
      'req', '-x509', '-new', '-key', `${name}.key`, '-subj', `/CN=${name}`, '-days', '2',
      '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign',
      '-out', `${name}.pem`,
    );
  };
  const pair = (name: string): KeyPair => ({
    cert: read(`${name}.pem`),
    key: read(`${name}.key`),
    certPath: join(dir, `${name}.pem`),
    keyPath: join(dir, `${name}.key`),
  });
  const leaf = (name: string, ca: string, ext: string, opts: { pass?: string; validity?: string[] } = {}) => {
    ossl('genpkey', ...EC, '-out', `${name}.plain`);
    ossl('req', '-new', '-key', `${name}.plain`, '-subj', `/CN=${name}`, '-out', `${name}.csr`);
    if (opts.pass) ossl('pkcs8', '-topk8', '-v2', 'aes-256-cbc', '-in', `${name}.plain`, '-passout', `pass:${opts.pass}`, '-out', `${name}.key`);
    else ossl('pkcs8', '-topk8', '-nocrypt', '-in', `${name}.plain`, '-out', `${name}.key`);
    writeFileSync(join(dir, `${name}.ext`), ext);
    ossl(
      'x509', '-req', '-in', `${name}.csr`, '-CA', `${ca}.pem`, '-CAkey', `${ca}.key`, '-CAcreateserial',
      ...(opts.validity ?? ['-days', '2']), '-extfile', `${name}.ext`, '-out', `${name}.pem`,
    );
    return pair(name);
  };

  makeCa('ca');
  makeCa('foreign');
  const server = leaf('server', 'ca', 'subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\n');
  const clientExt = 'basicConstraints=CA:FALSE\nextendedKeyUsage=clientAuth\n';
  const client = leaf('client', 'ca', clientExt, { pass: passphrase });
  const foreignClient = leaf('fclient', 'foreign', clientExt, { pass: passphrase });
  const expiredClient = leaf('xclient', 'ca', clientExt, {
    pass: passphrase,
    validity: ['-not_before', '20200101000000Z', '-not_after', '20200102000000Z'],
  });
  ossl(
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', 'ss.key', '-out', 'ss.pem',
    '-subj', '/CN=localhost', '-days', '2', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
  );

  return {
    dir,
    ca: read('ca.pem'),
    server,
    client: { ...client, passphrase },
    foreignClient: { ...foreignClient, passphrase },
    expiredClient: { ...expiredClient, passphrase },
    selfSignedServer: pair('ss'),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
