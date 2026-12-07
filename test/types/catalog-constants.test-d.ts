import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type { CATALOG_DIRECTORIES, CATALOG_DOCUMENT_TYPES, CATALOG_SCHEME_CODES, CatalogDirectory, CatalogDocumentType, CatalogSchemeCode, RouteSelection } from '../../src/index.js';
import type { routeSelectionSchema } from '../../src/schemas/catalog.js';

describe('catalog types', () => {
  it('FR-046: CatalogDirectory is the exact literal union of its list', () => {
    expectTypeOf<CatalogDirectory>().toEqualTypeOf<'PEPPOL' | 'NEA' | 'NEMHANDEL' | 'INFOLINK' | 'TIEKE' | 'KIVRA'>();
    expectTypeOf<(typeof CATALOG_DIRECTORIES)[number]>().toEqualTypeOf<CatalogDirectory>();
  });

  it('FR-046: CatalogDocumentType is the exact literal union of its list', () => {
    expectTypeOf<CatalogDocumentType>().toEqualTypeOf<'INVOICE'>();
    expectTypeOf<(typeof CATALOG_DOCUMENT_TYPES)[number]>().toEqualTypeOf<CatalogDocumentType>();
  });

  it('FR-046: CatalogSchemeCode is the exact union of the scheme codes', () => {
    expectTypeOf<CatalogSchemeCode>().toEqualTypeOf<'0007' | '0088' | '0192' | '0184' | '0037' | '0213' | '0060' | '9908' | '9925'>();
    expectTypeOf<(typeof CATALOG_SCHEME_CODES)[number]>().toEqualTypeOf<CatalogSchemeCode>();
  });

  it('FR-048: RouteSelection equals the type inferred from the response schema', () => {
    expectTypeOf<RouteSelection>().toEqualTypeOf<z.output<typeof routeSelectionSchema>>();
  });
});
