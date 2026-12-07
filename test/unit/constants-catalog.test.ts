import { describe, expect, it } from 'vitest';
import {
  CATALOG_DIRECTORIES,
  CATALOG_DIRECTORY_INFO,
  CATALOG_DOCUMENT_TYPES,
  CATALOG_SCHEME_CODE_INFO,
  CATALOG_SCHEME_CODES,
  ENDPOINTS,
} from '../../src/index.ts';

type Info = Record<string, { name: string; description: string }>;

describe('catalog value lists', () => {
  it('FR-046: directories are exactly the six vendor values', () => {
    expect([...CATALOG_DIRECTORIES]).toEqual(['PEPPOL', 'NEA', 'NEMHANDEL', 'INFOLINK', 'TIEKE', 'KIVRA']);
  });

  it('FR-046: document types are exactly INVOICE', () => {
    expect([...CATALOG_DOCUMENT_TYPES]).toEqual(['INVOICE']);
  });

  it('FR-046: scheme codes are exactly the nine observed-accepted codes', () => {
    expect([...CATALOG_SCHEME_CODES]).toEqual(['0007', '0088', '0192', '0184', '0037', '0213', '0060', '9908', '9925']);
  });

  it('FR-046: every directory has a non-empty name and description', () => {
    for (const d of CATALOG_DIRECTORIES) {
      const e = (CATALOG_DIRECTORY_INFO as Info)[d];
      expect(e?.name.trim()).toBeTruthy();
      expect(e?.description.trim()).toBeTruthy();
    }
  });

  it('FR-046: every scheme code has a non-empty name and description', () => {
    for (const c of CATALOG_SCHEME_CODES) {
      const e = (CATALOG_SCHEME_CODE_INFO as Info)[c];
      expect(e?.name.trim()).toBeTruthy();
      expect(e?.description.trim()).toBeTruthy();
    }
  });

  it('FR-046: NEA description says the vendor gives no explanation', () => {
    expect((CATALOG_DIRECTORY_INFO as Info)['NEA']?.description).toMatch(/no explanation/i);
  });

  it('FR-046: INFOLINK is described as the vendor internal directory', () => {
    expect((CATALOG_DIRECTORY_INFO as Info)['INFOLINK']?.description).toMatch(/internal/i);
  });

  it('FR-046: lists and info objects are frozen', () => {
    for (const v of [CATALOG_DIRECTORIES, CATALOG_DOCUMENT_TYPES, CATALOG_SCHEME_CODES, CATALOG_DIRECTORY_INFO, CATALOG_SCHEME_CODE_INFO]) {
      expect(Object.isFrozen(v)).toBe(true);
    }
  });

  it('FR-046: catalog endpoint paths', () => {
    expect(ENDPOINTS.catalog.company).toBe('/rest/edi/v1/catalog/routeselector/companies');
    expect(ENDPOINTS.catalog.address).toBe('/rest/edi/v1/catalog/routeselector/addresses');
  });
});
