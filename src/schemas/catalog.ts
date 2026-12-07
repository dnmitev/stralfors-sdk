// Lenient response schema of the EDI Catalog route selector, typed against the public types.
// Unknown fields are kept; every field is optional (the vendor spec declares none required).
import { z } from 'zod';
import type { CatalogRoute, RouteSelection } from '../types/catalog.js';

const route: z.ZodType<CatalogRoute> = z.looseObject({
  directory: z.string().exactOptional(),
  address: z.string().exactOptional(),
  format: z.string().exactOptional(),
  code: z.string().exactOptional(),
  infolink: z.looseObject({ address: z.string().exactOptional(), messageType: z.string().exactOptional() }).exactOptional(),
});

// D-CATALOG-NO-MATCH-200: no match answers `preferredRoute: null` and an empty `routes`.
export const routeSelectionSchema = z
  .looseObject({ preferredRoute: route.nullish(), routes: z.array(route).nullish(), error: z.unknown().optional() })
  .transform(({ preferredRoute, routes, ...rest }): RouteSelection => ({ ...rest, ...(preferredRoute ? { preferredRoute } : {}), routes: routes ?? [] }));
