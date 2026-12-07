import { describe, expect, it } from 'vitest';
import { routeSelectionSchema } from '../../src/schemas/catalog.ts';

describe('catalog response schema', () => {
  it('FR-049 D-CATALOG-NO-MATCH-200 D-CATALOG-ERROR-FIELD: no-match body -> empty selection, no preferredRoute, error null kept', () => {
    const out = routeSelectionSchema.parse({ preferredRoute: null, routes: [], error: null });
    expect(out.routes).toEqual([]);
    expect('preferredRoute' in out).toBe(false);
    expect(out.error).toBeNull();
  });

  it('FR-048: found route with infolink parses and keeps unknown fields', () => {
    const body = {
      preferredRoute: { directory: 'INFOLINK', address: 'example-address-1', format: 'EXAMPLE-FORMAT', code: '0192', extraRouteField: 1, infolink: { address: 'example-infolink', messageType: 'EXAMPLE', extraInfolink: true } },
      routes: [{ directory: 'PEPPOL', address: 'example-address-2' }],
      extraTop: 'x',
    };
    const out = routeSelectionSchema.parse(body);
    expect(out).toMatchObject(body);
    expect(out.preferredRoute?.infolink?.['extraInfolink']).toBe(true);
  });

  it.each([['null', { routes: null }], ['missing', {}]])('FR-048: routes %s becomes []', (_n, body) => {
    expect(routeSelectionSchema.parse(body).routes).toEqual([]);
  });

  it('FR-048: an unknown directory string is kept', () => {
    expect(routeSelectionSchema.parse({ routes: [{ directory: 'FUTURE_DIR' }] }).routes[0]?.directory).toBe('FUTURE_DIR');
  });

  it('FR-048: every route field is optional', () => {
    expect(routeSelectionSchema.parse({ routes: [{}], preferredRoute: {} }).routes).toEqual([{}]);
  });

  it.each([['string', 'nope'], ['null', null], ['array', []]])('FR-048: a non-object answer (%s) fails', (_n, v) => {
    expect(routeSelectionSchema.safeParse(v).success).toBe(false);
  });

  // Fields are typed in the public types, so a wrong-typed value is a schema error (unknown extras stay tolerated).
  it.each([
    ['directory', { directory: 5 }],
    ['address', { address: 5 }],
    ['format', { format: {} }],
    ['code', { code: 7 }],
    ['infolink', { infolink: 'x' }],
    ['infolink.address', { infolink: { address: 5 } }],
    ['infolink.messageType', { infolink: { messageType: [] } }],
  ])('FR-048: wrong-typed route field %s fails (preferredRoute and routes[])', (_n, route) => {
    expect(routeSelectionSchema.safeParse({ preferredRoute: route }).success).toBe(false);
    expect(routeSelectionSchema.safeParse({ routes: [route] }).success).toBe(false);
  });

  it.each([['string', 'x'], ['object', {}], ['number', 1]])('FR-048: routes of type %s fails', (_n, routes) => {
    expect(routeSelectionSchema.safeParse({ routes }).success).toBe(false);
  });

  it('FR-048: preferredRoute that is not an object fails', () => {
    expect(routeSelectionSchema.safeParse({ preferredRoute: 'x' }).success).toBe(false);
  });
});
