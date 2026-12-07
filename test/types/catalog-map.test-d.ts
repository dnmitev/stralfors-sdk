import { describe, expectTypeOf, it } from 'vitest';
import type * as Main from '../../src/index.js';
import { routeReachability, type Reachability } from '../../src/helpers.js';
import type { InfolinkRoute, RouteSelection } from '../../src/index.js';

describe('routeReachability types', () => {
  it('FR-051: takes RouteSelection and returns Reachability', () => {
    expectTypeOf(routeReachability).parameter(0).toEqualTypeOf<RouteSelection>();
    expectTypeOf(routeReachability).returns.toEqualTypeOf<Reachability>();
  });

  it('FR-051: Reachability is the exact union', () => {
    expectTypeOf<Reachability>().toEqualTypeOf<
      | { reachable: false }
      | {
          reachable: true;
          directory?: string;
          format?: string;
          address?: string;
          infolink?: InfolinkRoute;
          source: 'preferred' | 'first-route';
        }
    >();
  });

  it('FR-051: narrows on reachable', () => {
    const r = routeReachability({ routes: [] });
    if (r.reachable) {
      expectTypeOf(r.source).toEqualTypeOf<'preferred' | 'first-route'>();
      expectTypeOf(r.infolink).toEqualTypeOf<InfolinkRoute | undefined>();
    } else {
      expectTypeOf(r).toEqualTypeOf<{ reachable: false }>();
    }
  });

  it('FR-051: not exported from the main entry point', () => {
    expectTypeOf<'routeReachability'>().not.toExtend<keyof typeof Main>();
    expectTypeOf<'Reachability'>().not.toExtend<keyof typeof Main>();
  });
});
