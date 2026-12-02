// Rules fetch through the public client against the local mTLS server (Story 4 #5, FR-016).
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { corpusRules } from '../helpers/fixtures/rules.ts';
import { generatePki, type Pki } from '../helpers/pki.ts';
import { json, startServer, type TestServer } from '../helpers/server.ts';

const OMNI = '/rest/outputmanagement/apiomni/v2';
const TYPES = ['invoices', 'letters'] as const;

let pki: Pki;
let server: TestServer;
const open: StralforsClient[] = [];

const client = () => {
  const c = createClient({
    environment: 'test',
    baseUrl: server.url,
    ca: pki.ca,
    timeoutMs: 5_000,
    credentials: {
      clientId: `client-${randomUUID()}`,
      clientSecret: `secret-${randomUUID()}`,
      cert: pki.client.cert,
      key: pki.client.key,
      passphrase: pki.client.passphrase,
    },
  });
  open.push(c);
  return c;
};
const query = (i: number) => new URL(server.apiRequests()[i]!.url, 'https://x').searchParams;

beforeAll(() => {
  pki = generatePki();
});
afterAll(() => pki.cleanup());
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close()));
  await server?.close();
});

describe.each(TYPES)('%s rules', (type) => {
  const serve = async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/${type}/rules`, (_q, res) => json(res, 200, corpusRules(type, 'Kivra')));
  };

  it('Story 4 #5, FR-016, D-RULES-TEMPLATE-HIDDEN: no template given -> templateStandardId=0 is requested', async () => {
    await serve();
    await client().omni[type].rules({ channel: 'Kivra' });
    expect(query(0).get('channel')).toBe('Kivra');
    expect(query(0).get('templateStandardId')).toBe('0');
  });

  it('FR-016: an explicit template is requested as given', async () => {
    await serve();
    await client().omni[type].rules({ channel: 'Kivra', templateStandardId: 2 });
    expect(query(0).get('templateStandardId')).toBe('2');
  });

  it('FR-005: the rules answer is returned as received', async () => {
    await serve();
    await expect(client().omni[type].rules({ channel: 'Kivra' })).resolves.toMatchObject({ channel: 'Kivra', rules: corpusRules(type, 'Kivra').rules });
  });
});
