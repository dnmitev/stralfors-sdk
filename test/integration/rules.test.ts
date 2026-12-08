// Rules fetch through the public client against the local mTLS server (Story 4 #5, FR-016).
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type StralforsClient } from '../../src/index.ts';
import { parseRules } from '../../src/helpers.ts';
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
  // server first: destroying its sockets ends stalled requests that a graceful client close would wait on
  await server?.close();
  await Promise.all(open.splice(0).map((c) => c.close()));
});

describe.each(TYPES)('%s rules', (type) => {
  const serve = async () => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/${type}/rules`, (_q, res) => json(res, 200, corpusRules(type, 'Kivra')));
  };

  it.runIf(type === 'invoices')('Story 4 #5, FR-016, D-RULES-TEMPLATE-HIDDEN: no template given -> templateStandardId=0 is requested', async () => {
    await serve();
    await client().omni.invoices.rules({ channel: 'Kivra' });
    expect(query(0).get('channel')).toBe('Kivra');
    expect(query(0).get('templateStandardId')).toBe('0');
  });

  it.runIf(type === 'invoices')('FR-016: an explicit template is requested as given', async () => {
    await serve();
    await client().omni.invoices.rules({ channel: 'Kivra', templateStandardId: 2 });
    expect(query(0).get('templateStandardId')).toBe('2');
  });

  it('FR-005: the rules answer is returned as received', async () => {
    await serve();
    await expect(client().omni[type].rules({ channel: 'Kivra' })).resolves.toMatchObject({ channel: 'Kivra', rules: corpusRules(type, 'Kivra').rules });
  });
});

const serveLetterRules = async () => {
  server = await startServer(pki);
  server.route(`GET ${OMNI}/letters/rules`, (_q, res) => json(res, 200, corpusRules('letters', 'Kivra')));
};

describe('letters rules query (FR-016, D-RULES-TEMPLATE-HIDDEN)', () => {

  it('FR-016, D-RULES-TEMPLATE-HIDDEN: letters rules with no layout given -> layoutStandardId=0, no templateStandardId', async () => {
    await serveLetterRules();
    await client().omni.letters.rules({ channel: 'Kivra' });
    expect(query(0).get('channel')).toBe('Kivra');
    expect(query(0).get('layoutStandardId')).toBe('0');
    expect(query(0).has('templateStandardId')).toBe(false);
  });

  it('FR-016: letters rules with an explicit layout -> layoutStandardId as given, no templateStandardId', async () => {
    await serveLetterRules();
    await client().omni.letters.rules({ channel: 'Kivra', layoutStandardId: 2 });
    expect(query(0).get('channel')).toBe('Kivra');
    expect(query(0).get('layoutStandardId')).toBe('2');
    expect(query(0).has('templateStandardId')).toBe(false);
  });
});

describe('nullable rules answer fields (FR-016, Story 4 #5)', () => {
  const NULL_NODE = { id: null, tag: null, parameter: null, ruleCriterias: ['Required'], expectedPattern: null, exampleValue: null, hasDependencies: false, dependencyOperator: null, dependencies: null };
  const bodies = {
    'null id, parameter and dependencies': { channel: 'Kivra', templateStandardId: 0, emailTemplateStandardId: 0, rules: [NULL_NODE] },
    'null rules': { channel: 'Kivra', templateStandardId: 0, emailTemplateStandardId: 0, rules: null },
  };

  it.each(Object.entries(bodies))('FR-016: %s -> returned as received, no schema error, and parseRules does not throw', async (_name, body) => {
    server = await startServer(pki);
    server.route(`GET ${OMNI}/invoices/rules`, (_q, res) => json(res, 200, body));
    const answer = await client().omni.invoices.rules({ channel: 'Kivra' });
    expect(answer).toEqual(body);
    expect(() => parseRules(answer)).not.toThrow();
  });
});
