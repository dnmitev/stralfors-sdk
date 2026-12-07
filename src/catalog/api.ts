// EDI Catalog route selection (FR-044, FR-045). Identifiers travel in the query: the vendor offers no body (constitution 1.5.2).
import type { CallOptions } from '../config.js';
import { ENDPOINTS } from '../constants.js';
import { withQuery } from '../omni/documents.js';
import { routeSelectionSchema } from '../schemas/catalog.js';
import type { Transport } from '../transport/request.js';
import type { CatalogOrganizationQuery, RouteSelection } from '../types/catalog.js';
import { checkOrganizationQuery } from './checks.js';

/** EDI Catalog operations. */
export interface CatalogApi {
  /** selects routes for an organisation number; checked locally first (FR-047). No match resolves to an empty selection (FR-049). */
  routeForOrganization(query: CatalogOrganizationQuery, opts?: CallOptions): Promise<RouteSelection>;
}

export function catalogApi(request: Transport['request']): CatalogApi {
  return {
    async routeForOrganization(query, opts) {
      const operation = 'catalog.routeForOrganization';
      checkOrganizationQuery(query, operation);
      const { code, organizationNumber, sender, tenantId, directories, directoryOrder, documentTypes } = query;
      const path = withQuery(ENDPOINTS.catalog.company, {
        code,
        organizationNumber,
        documentTypes: documentTypes?.length ? documentTypes : ['INVOICE'],
        directories,
        // joined first: withQuery repeats any array key
        directoryOrder: directoryOrder?.length ? directoryOrder.join(',') : undefined,
        sender,
        tenantId,
      });
      return request({ operation, method: 'GET', path, schema: routeSelectionSchema }, opts);
    },
  };
}
