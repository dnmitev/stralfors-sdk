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
});
