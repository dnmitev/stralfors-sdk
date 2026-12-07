// EDI Catalog route selection (FR-044, FR-045). Identifiers travel in the query: the vendor offers no body (constitution 1.5.2).
import type { CallOptions } from '../config.js';
import { ENDPOINTS } from '../constants.js';
import { withQuery } from '../omni/documents.js';
import { routeSelectionSchema } from '../schemas/catalog.js';
import type { Transport } from '../transport/request.js';
import type { CatalogAddressQuery, CatalogOrganizationQuery, RouteSelection } from '../types/catalog.js';
import { checkAddressQuery, checkOrganizationQuery } from './checks.js';

/** EDI Catalog operations. */
export interface CatalogApi {
  /** selects routes for an organisation number; checked locally first (FR-047). No match resolves to an empty selection (FR-049). */
  routeForOrganization(query: CatalogOrganizationQuery, opts?: CallOptions): Promise<RouteSelection>;
  /** selects routes for an electronic address; checked locally first (FR-047). No match resolves to an empty selection (FR-049). */
  routeForAddress(query: CatalogAddressQuery, opts?: CallOptions): Promise<RouteSelection>;
}

export function catalogApi(request: Transport['request']): CatalogApi {
  const route = (
    operation: string,
    base: string,
    id: { organizationNumber: string } | { address: string },
    q: CatalogOrganizationQuery | CatalogAddressQuery,
    opts?: CallOptions,
  ) => {
    const { code, sender, tenantId, directories, directoryOrder, documentTypes } = q;
    const path = withQuery(base, {
      code,
      ...id,
      documentTypes: documentTypes?.length ? documentTypes : ['INVOICE'],
      directories,
      // joined first: withQuery repeats any array key
      directoryOrder: directoryOrder?.length ? directoryOrder.join(',') : undefined,
      sender,
      tenantId,
    });
    return request({ operation, method: 'GET', path, schema: routeSelectionSchema }, opts);
  };
  return {
    async routeForOrganization(query, opts) {
      const operation = 'catalog.routeForOrganization';
      checkOrganizationQuery(query, operation);
      return route(operation, ENDPOINTS.catalog.company, { organizationNumber: query.organizationNumber }, query, opts);
    },
    async routeForAddress(query, opts) {
      const operation = 'catalog.routeForAddress';
      checkAddressQuery(query, operation);
      return route(operation, ENDPOINTS.catalog.address, { address: query.address }, query, opts);
    },
  };
}
