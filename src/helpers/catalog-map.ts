// Route reachability helper (FR-051). Pure; reads only the route fields it returns, never `code` or `error`.
import type { InfolinkRoute, RouteSelection } from '../types/catalog.js';

/** Whether a recipient can be reached by a route, and by which one. */
export type Reachability =
  | { reachable: false }
  | {
      reachable: true;
      directory?: string;
      format?: string;
      address?: string;
      infolink?: InfolinkRoute;
      /** `preferred` for the preferred route, `first-route` when it fell back to the first listed route */
      source: 'preferred' | 'first-route';
    };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reduces a route selection to the route to use: the preferred route, else the first route. Never throws. */
export function routeReachability(selection: RouteSelection): Reachability {
  const s: unknown = selection;
  if (!isObject(s)) return { reachable: false };
  const preferred = isObject(s.preferredRoute) ? s.preferredRoute : undefined;
  const first = Array.isArray(s.routes) && isObject(s.routes[0]) ? s.routes[0] : undefined;
  const route = preferred ?? first;
  if (!route) return { reachable: false };
  const out: Reachability = { reachable: true, source: preferred ? 'preferred' : 'first-route' };
  for (const k of ['directory', 'format', 'address'] as const) if (typeof route[k] === 'string') out[k] = route[k];
  if (isObject(route.infolink)) out.infolink = route.infolink as unknown as InfolinkRoute;
  return out;
}
