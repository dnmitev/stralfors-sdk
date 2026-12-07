// Local EDI Catalog request checks (FR-047). Errors name top-level fields only, never values.
import { CATALOG_DIRECTORIES, CATALOG_DOCUMENT_TYPES } from '../constants.js';
import { StralforsError } from '../errors/error.js';
import { rec } from '../errors/map.js';

const names = (v: unknown, allowed: readonly string[]) => Array.isArray(v) && v.every((x) => typeof x === 'string' && allowed.includes(x));

/** Checks the organisation-number search; `sender` and `tenantId` pass through unchecked. */
export function checkOrganizationQuery(query: unknown, operation: string): void {
  const q = rec(query) ?? {};
  const bad: string[] = [];
  // D-CATALOG-ICD-CODE: exactly four digits; `$` alone would accept a trailing newline
  if (typeof q['code'] !== 'string' || !/^\d{4}$/.test(q['code'])) bad.push('code');
  const org = q['organizationNumber'];
  if (q['address'] !== undefined) bad.push('address', 'organizationNumber');
  else if (typeof org !== 'string' || org.trim() === '') bad.push('organizationNumber', ...(org === undefined ? ['address'] : []));
  // D-CATALOG-DIRECTORIES-INVALID, D-CATALOG-ORDER-INVALID
  if (q['directories'] !== undefined && !names(q['directories'], CATALOG_DIRECTORIES)) bad.push('directories');
  if (q['directoryOrder'] !== undefined && !names(q['directoryOrder'], CATALOG_DIRECTORIES)) bad.push('directoryOrder');
  if (q['documentTypes'] !== undefined && !names(q['documentTypes'], CATALOG_DOCUMENT_TYPES)) bad.push('documentTypes');
  if (bad.length > 0) throw new StralforsError('request_invalid', { operation, fields: bad });
}
