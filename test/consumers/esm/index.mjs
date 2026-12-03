// FR-041 (a), FR-032: ESM consumer of the packed tarball. Creates a client against a local mTLS
// server, catches an SDK error and checks that both builds recognise it.
// The runner passes the throwaway test PKI as JSON in STRALFORS_CONSUMER_PKI:
// { ca, server: { cert, key }, client: { cert, key, passphrase } } (PEM strings).
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { VERSION, createClient, isStralforsError } from '@dnmitev/stralfors-sdk';

/** @type {(msg: string) => never} */
const fail = (msg) => {
  console.error(`FR-032: ${msg}`);
  process.exit(1);
};
if (typeof VERSION !== 'string' || VERSION.length === 0) fail('VERSION missing from ESM build');
const raw = process.env['STRALFORS_CONSUMER_PKI'];
if (raw === undefined) fail('STRALFORS_CONSUMER_PKI not set by the runner');
const pki = JSON.parse(String(raw));

let requests = 0;
// Every request, the token request included, is refused: the client must surface an auth error.
const server = createServer({ key: pki.server.key, cert: pki.server.cert, ca: pki.ca, requestCert: true, rejectUnauthorized: true }, (_req, res) => {
  requests++;
  res.writeHead(401, { 'content-type': 'application/json' });
  res.end('{}');
});
await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
const address = server.address();
const port = typeof address === 'object' && address !== null ? address.port : 0;

const client = createClient({
  environment: 'test',
  baseUrl: `https://127.0.0.1:${port}`,
  ca: pki.ca,
  credentials: { clientId: `client-${randomUUID()}`, clientSecret: `secret-${randomUUID()}`, cert: pki.client.cert, key: pki.client.key, passphrase: pki.client.passphrase },
});
/** @type {unknown} */
let caught;
try {
  await client.scopes();
} catch (e) {
  caught = e;
}
await client.close();
server.close();

if (requests === 0) fail('the local mTLS server saw no request');
if (!isStralforsError(caught)) fail('ESM isStralforsError does not recognise an ESM error');
if (caught.kind !== 'auth') fail(`expected kind auth, got ${caught.kind}`);
const cjs = createRequire(import.meta.url)('@dnmitev/stralfors-sdk');
if (cjs.isStralforsError(caught) !== true) fail('CommonJS isStralforsError does not recognise an ESM error');
console.log(`${VERSION} ${caught.kind}`);
