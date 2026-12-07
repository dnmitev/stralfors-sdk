// EDI Catalog Search queries and answers (data-model.md).
import type { CatalogDirectory, CatalogDocumentType, CatalogSchemeCode } from '../constants.js';

/** Parameters both catalog searches share. */
export interface CatalogQueryBase {
  /** ICD scheme code of the identifier: exactly four digits. */
  code: CatalogSchemeCode | (string & {});
  /** Document types to find routes for; defaults to `['INVOICE']`, an empty list means the default. */
  documentTypes?: CatalogDocumentType[];
  /** Directories to search; an empty list searches all. */
  directories?: CatalogDirectory[];
  /** Order in which directories are preferred; an empty list leaves the order to the API. */
  directoryOrder?: CatalogDirectory[];
  /** Sender identifier, passed through. */
  sender?: string;
  /** The sender's Kivra tenant id, passed through. */
  tenantId?: string;
}

/** Search by organisation number. */
export interface CatalogOrganizationQuery extends CatalogQueryBase {
  /** Organisation number in the scheme of `code`; not blank. */
  organizationNumber: string;
  address?: never;
}

/** Search by electronic address. */
export interface CatalogAddressQuery extends CatalogQueryBase {
  /** Electronic address; not blank. */
  address: string;
  organizationNumber?: never;
}

/** The Infolink part of a route sent through Infolink. */
export interface InfolinkRoute {
  address?: string;
  messageType?: string;
  [key: string]: unknown;
}

/** One way to reach a recipient. */
export interface CatalogRoute {
  /** Unknown directories are kept as received. */
  directory?: CatalogDirectory | (string & {});
  /** The recipient's address in that directory. */
  address?: string;
  /** Document format to send. */
  format?: string;
  /** Scheme code of the address. */
  code?: string;
  /** Present for routes sent through Infolink. */
  infolink?: InfolinkRoute;
  [key: string]: unknown;
}

/** The API's answer; an empty `routes` and no `preferredRoute` mean nothing matched. */
export interface RouteSelection {
  preferredRoute?: CatalogRoute;
  routes: CatalogRoute[];
  /** Kept as received; the API sends `null` today (D-CATALOG-ERROR-FIELD). */
  error?: unknown;
  [key: string]: unknown;
}
