import { describe, expectTypeOf, it } from 'vitest';
import { createClient, isStralforsError, type CallOptions, type CatalogOrganizationQuery, type CatalogSchemeCode, type RouteSelection } from '../../src/index.js';

declare const client: ReturnType<typeof createClient>;
declare const caught: unknown;
const code = '0007';
const organizationNumber = 'org-0000000001';

describe('catalog client types', () => {
  it('FR-044: routeForOrganization returns Promise<RouteSelection>', () => {
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-044: the opts argument is CallOptions and optional', () => {
    expectTypeOf(client.catalog.routeForOrganization).parameter(1).toEqualTypeOf<CallOptions | undefined>();
    expectTypeOf(client.catalog.routeForOrganization).parameter(0).toEqualTypeOf<CatalogOrganizationQuery>();
  });

  it('FR-047: a complete query with lists type-checks', () => {
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber, documentTypes: ['INVOICE'], directories: ['PEPPOL', 'KIVRA'], directoryOrder: ['PEPPOL', 'INFOLINK'], sender: 'example', tenantId: 'tenant-0001' })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: both identifiers do not type-check', () => {
    // @ts-expect-error organisation number and address are exclusive
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber, address: 'example.com:0000' })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: neither identifier does not type-check', () => {
    // @ts-expect-error one identifier is required
    expectTypeOf(client.catalog.routeForOrganization({ code })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: an unknown document type does not type-check', () => {
    // @ts-expect-error PAYSLIP is not a catalog document type
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber, documentTypes: ['PAYSLIP'] })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: an unknown directory does not type-check', () => {
    // @ts-expect-error NOPE is not a directory
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber, directories: ['NOPE'] })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-047: an unknown directory in directoryOrder does not type-check', () => {
    // @ts-expect-error NOPE is not a directory
    expectTypeOf(client.catalog.routeForOrganization({ code, organizationNumber, directoryOrder: ['NOPE'] })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-046: a four-digit string outside CatalogSchemeCode still type-checks', () => {
    const other: string = '1234';
    expectTypeOf<'1234'>().not.toExtend<CatalogSchemeCode>();
    expectTypeOf(client.catalog.routeForOrganization({ code: other, organizationNumber })).toEqualTypeOf<Promise<RouteSelection>>();
  });

  it('FR-049: a caught catalog error narrows by kind', () => {
    if (!isStralforsError(caught)) return;
    expectTypeOf(caught.kind).toBeString();
    if (caught.kind === 'bad_request') expectTypeOf(caught.fields).toExtend<readonly string[]>();
    if (caught.kind === 'request_invalid') expectTypeOf(caught.fields).toExtend<readonly string[]>();
    if (caught.kind === 'forbidden') expectTypeOf(caught.status).toEqualTypeOf<number | undefined>();
  });

  it('FR-049: a switch over kind is exhaustive', () => {
    if (!isStralforsError(caught)) return;
    const label = (): string => {
      switch (caught.kind) {
        case 'config': case 'tls': case 'auth': case 'forbidden': case 'agreement_not_found': case 'route_not_found':
        case 'bad_request': case 'validation_failed': case 'conflict': case 'rate_limited': case 'upstream': case 'timeout':
        case 'too_large': case 'schema': case 'token_format': case 'request_invalid': case 'not_dry_run': case 'cancelled':
          return caught.kind;
        default:
          expectTypeOf(caught).toBeNever();
          return 'unreachable';
      }
    };
    void label;
  });
});
