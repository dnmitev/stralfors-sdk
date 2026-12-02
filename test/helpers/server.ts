// In-process HTTPS server that requires a client certificate issued by the test CA (research R11).
// Scripted routes, a request log and a token endpoint that issues synthetic unsigned JWTs.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import type { AddressInfo, Socket } from 'node:net';
import type { Pki } from './pki.ts';

export const TOKEN_PATH = '/v1/oidc/token';

/** Unsigned JWT with the given payload; the SDK reads claims only, never verifies signatures. */
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function fakeJwt(payload: Record<string, unknown>): string {
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.c2ln`;
}

export interface LoggedRequest {
  method: string;
  /** path with query */
  url: string;
  headers: IncomingMessage['headers'];
  /** request body text, filled once fully received */
  body: string;
}
export type Handler = (req: IncomingMessage, res: ServerResponse, entry: LoggedRequest) => void | Promise<void>;

export interface TestServer {
  /** https://127.0.0.1:<port> */
  url: string;
  /** every request that reached the HTTP layer, token requests included */
  requests: LoggedRequest[];
  tokenRequests(): LoggedRequest[];
  apiRequests(): LoggedRequest[];
  /** access tokens issued so far, in order */
  issued: string[];
  /** client connections currently open */
  connections(): number;
  /** adds or replaces a route; key is `METHOD /path` (query ignored) */
  route(key: string, handler: Handler): void;
  close(): Promise<void>;
}
export interface ServerOptions {
  serverCert?: 'trusted' | 'selfSigned';
  /** replaces the default token answer (200, JWT, expires_in 3600) */
  token?: Handler;
}

export const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

export async function startServer(pki: Pki, opts: ServerOptions = {}): Promise<TestServer> {
  const id = opts.serverCert === 'selfSigned' ? pki.selfSignedServer : pki.server;
  const requests: LoggedRequest[] = [];
  const issued: string[] = [];
  const routes = new Map<string, Handler>();
  const sockets = new Set<Socket>();

  const defaultToken: Handler = (_req, res) => {
    const access = fakeJwt({ scope: 'apiomni.read apiomni.write', exp: Math.floor(Date.now() / 1000) + 3600, jti: randomUUID() });
    issued.push(access);
    json(res, 200, { access_token: access, token_type: 'Bearer', expires_in: 3600 });
  };
  routes.set(`POST ${TOKEN_PATH}`, opts.token ?? defaultToken);

  const server = createServer({ key: id.key, cert: id.cert, ca: pki.ca, requestCert: true, rejectUnauthorized: true }, (req, res) => {
    const entry: LoggedRequest = { method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: '' };
    requests.push(entry);
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      entry.body = Buffer.concat(chunks).toString('utf8');
      const path = new URL(entry.url, 'https://x').pathname;
      const handler = routes.get(`${entry.method} ${path}`);
      if (!handler) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('no mapping rule matched');
        return;
      }
      void Promise.resolve(handler(req, res, entry)).catch(() => res.destroy());
    });
  });
  server.on('connection', (s: Socket) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  server.on('tlsClientError', () => {});
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  const isToken = (r: LoggedRequest) => r.url.split('?')[0] === TOKEN_PATH;
  return {
    url: `https://127.0.0.1:${port}`,
    requests,
    tokenRequests: () => requests.filter(isToken),
    apiRequests: () => requests.filter((r) => !isToken(r)),
    issued,
    connections: () => sockets.size,
    route: (key, handler) => void routes.set(key, handler),
    close: () =>
      new Promise<void>((r) => {
        for (const s of sockets) s.destroy();
        server.close(() => r());
      }),
  };
}
