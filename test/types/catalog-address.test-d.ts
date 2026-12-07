import { describe, expectTypeOf, it } from 'vitest';
import { createClient, type CallOptions, type RouteSelection } from '../../src/index.js';

declare const client: ReturnType<typeof createClient>;
const code = '0007';
const address = 'example.com:0000';

describe('catalog address types', () => {
  it('FR-045: routeForAddress returns Promise<RouteSelection>', () => {
    expectTypeOf(client.catalog.routeForAddress({ code, address })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-045: the opts argument is CallOptions and optional', () => {
    expectTypeOf(client.catalog.routeForAddress).parameter(1).toEqualTypeOf<CallOptions | undefined>();
  });

  it('FR-045: a complete query with lists type-checks', () => {
    expectTypeOf(client.catalog.routeForAddress({ code, address, documentTypes: ['INVOICE'], directories: ['PEPPOL'], directoryOrder: ['TIEKE', 'PEPPOL'], sender: 'example', tenantId: 'tenant-0001' })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: a query carrying organizationNumber does not type-check', () => {
    // @ts-expect-error the address operation takes no organisation number
    expectTypeOf(client.catalog.routeForAddress({ code, organizationNumber: 'org-0000000001' })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: both identifiers do not type-check', () => {
    // @ts-expect-error organisation number and address are exclusive
    expectTypeOf(client.catalog.routeForAddress({ code, address, organizationNumber: 'org-0000000001' })).toEqualTypeOf<Promise<RouteSelection>>();
  });
});
