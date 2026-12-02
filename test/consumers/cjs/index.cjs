// FR-041 (a), FR-032: CommonJS consumer of the packed tarball. Creates a client against a local
// mTLS server, catches an SDK error and checks that both builds recognise it.
// The runner passes the throwaway test PKI as JSON in STRALFORS_CONSUMER_PKI:
// { ca, server: { cert, key }, client: { cert, key, passphrase } } (PEM strings).
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:https');
const { VERSION, createClient, isStralforsError } = require('@dnmitev/stralfors-sdk');

/** @type {(msg: string) => never} */
const fail = (msg) => {
  console.error(`FR-032: ${msg}`);
  process.exit(1);
};

async function main() {
  if (typeof VERSION !== 'string' || VERSION.length === 0) fail('VERSION missing from CommonJS build');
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
  if (!isStralforsError(caught)) fail('CommonJS isStralforsError does not recognise a CommonJS error');
  if (caught.kind !== 'auth') fail(`expected kind auth, got ${caught.kind}`);
  const esm = await import('@dnmitev/stralfors-sdk');
  if (esm.isStralforsError(caught) !== true) fail('ESM isStralforsError does not recognise a CommonJS error');
  console.log(`${VERSION} ${caught.kind}`);
}

main().catch((e) => fail(String(e)));
