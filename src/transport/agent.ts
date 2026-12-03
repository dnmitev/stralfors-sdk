// undici mTLS agent and the single HTTP exchange every call goes through (research R1, R2).
import { rootCertificates } from 'node:tls';
import { Agent, request, type Dispatcher } from 'undici';
import type { LoadedCredentials } from '../credentials.js';
import { StralforsError, isStralforsError } from '../errors/error.js';

/** One keep-alive pool per client; `ca` is added to the default roots, not a replacement. */
export function createAgent(c: LoadedCredentials, ca?: string | Uint8Array): Agent {
  return new Agent({
    connect: {
      cert: c.cert,
      key: c.key,
      ...(c.passphrase === undefined ? {} : { passphrase: c.passphrase }),
      ...(ca === undefined ? {} : { ca: [...rootCertificates, Buffer.from(ca)] }),
      rejectUnauthorized: true,
    },
  });
}

export interface RawResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

export interface ExchangeInit {
  method: Dispatcher.HttpMethod;
  headers: Record<string, string>;
  body?: string;
  maxBodyBytes: number;
  /** deadline of the call */
  timeout: AbortSignal;
  /** the caller's own signal */
  signal?: AbortSignal | undefined;
  operation: string;
}

const TLS_CODE = /^(ERR_SSL|ERR_TLS|ERR_OSSL|DEPTH_ZERO|UNABLE_TO_|SELF_SIGNED|CERT_|HOSTNAME_MISMATCH)/;
const RESET_CODE = /^(ECONNRESET|EPIPE|UND_ERR_SOCKET)/;
// D-TLS-RESET: under TLS 1.3 a refused client certificate arrives as a reset after the handshake.
// A reset counts as TLS until the pool has had one HTTP response, then as a keep-alive race.
// ponytail: a genuine network reset on the very first request is reported as tls.
const proven = new WeakSet<Dispatcher>();

const codeOf = (e: unknown): string => {
  for (let x = e, i = 0; x && i < 5; x = (x as { cause?: unknown }).cause, i++) {
    const code = (x as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
};

/** One request: timeout and caller abort, body size enforced while streaming. Throws StralforsError only. */
export async function exchange(dispatcher: Dispatcher, url: string, init: ExchangeInit): Promise<RawResponse> {
  const { operation } = init;
  const signal = init.signal ? AbortSignal.any([init.timeout, init.signal]) : init.timeout;
  try {
    const res = await request(url, { dispatcher, method: init.method, headers: init.headers, body: init.body ?? null, signal });
    proven.add(dispatcher);
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of res.body as AsyncIterable<Buffer>) {
      bytes += chunk.length;
      if (bytes > init.maxBodyBytes) {
        res.body.destroy();
        throw new StralforsError('too_large', { operation, status: res.statusCode });
      }
      chunks.push(chunk);
    }
    return { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') };
  } catch (e) {
    if (isStralforsError(e)) throw e;
    if (init.signal?.aborted) throw new StralforsError('cancelled', { operation });
    if (init.timeout.aborted) throw new StralforsError('timeout', { operation });
    const code = codeOf(e);
    const tls = TLS_CODE.test(code) || (RESET_CODE.test(code) && !proven.has(dispatcher));
    throw new StralforsError(tls ? 'tls' : 'upstream', { operation });
  }
}
