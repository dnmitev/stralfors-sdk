// Reachability helper (Story 4 #1, #2, FR-051; research R8). Pure, never throws.
import { describe, expect, it } from 'vitest';
import * as main from '../../src/index.ts';
import { routeReachability } from '../../src/helpers.ts';

type Selection = Parameters<typeof routeReachability>[0];

const preferred = { directory: 'PEPPOL', format: 'example-format', address: 'example.com:0000', code: '0007' };
const other = { directory: 'KIVRA', format: 'other-format', address: 'other.example.com' };

describe('routeReachability', () => {
  it('Story 4 #1: a preferred route is reachable with source preferred', () => {
    const selection: Selection = { preferredRoute: preferred, routes: [other, preferred] };
    expect(routeReachability(selection)).toStrictEqual({
      reachable: true,
      source: 'preferred',
      directory: 'PEPPOL',
      format: 'example-format',
      address: 'example.com:0000',
    });
  });

  it('Story 4 #1: the infolink part is returned when the preferred route has one', () => {
    const infolink = { address: 'infolink.example.com', messageType: 'example-type' };
    const selection: Selection = { preferredRoute: { ...preferred, directory: 'INFOLINK', infolink }, routes: [] };
    expect(routeReachability(selection)).toStrictEqual({
      reachable: true,
      source: 'preferred',
      directory: 'INFOLINK',
      format: 'example-format',
      address: 'example.com:0000',
      infolink,
    });
  });

  it('FR-051: Story 4: only string route fields are copied, missing or non-string ones are left out', () => {
    const malformed = { directory: 42, address: 'example.com:0000' } as unknown as Selection['routes'][number];
    expect(routeReachability({ preferredRoute: malformed, routes: [] })).toStrictEqual({
      reachable: true,
      source: 'preferred',
      address: 'example.com:0000',
    });
  });

  it('FR-051: without a preferred route the first route is used with source first-route', () => {
    const selection: Selection = { routes: [other, preferred] };
    expect(routeReachability(selection)).toStrictEqual({
      reachable: true,
      source: 'first-route',
      directory: 'KIVRA',
      format: 'other-format',
      address: 'other.example.com',
    });
  });

  it('FR-051: the preferred route wins over an earlier route', () => {
    const selection: Selection = { preferredRoute: preferred, routes: [other] };
    expect(routeReachability(selection)).toMatchObject({ source: 'preferred', directory: 'PEPPOL' });
  });

  it('Story 4 #2: an empty selection is not reachable', () => {
    expect(routeReachability({ routes: [] })).toStrictEqual({ reachable: false });
  });

  it('Story 4 #2: an empty object is not reachable', () => {
    expect(routeReachability({} as Selection)).toStrictEqual({ reachable: false });
  });

  it('FR-051: a selection whose only content is a non-null error is not reachable', () => {
    expect(routeReachability({ routes: [], error: { message: 'example failure' } })).toStrictEqual({ reachable: false });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'example'],
    ['a number', 42],
    ['an array', [preferred]],
    ['an object with non-array routes', { routes: 'example' }],
  ])('FR-051: garbage input (%s) never throws and is not reachable', (_name, input) => {
    expect(routeReachability(input as unknown as Selection)).toStrictEqual({ reachable: false });
  });

  it('FR-051: the helper is not exported from the main entry point', () => {
    expect(Object.keys(main)).not.toContain('routeReachability');
  });
});
