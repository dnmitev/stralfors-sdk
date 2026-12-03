// Formatting helpers for send requests (FR-015, FR-038).
import { sha256 } from '../omni/attachments.js';
import type { EmbeddedDocumentBinaryObject } from '../types/omni.js';

/** `YYYY-MM-DDTHH:mm:ssZ` in UTC, milliseconds dropped (D-OMNI-TIMESTAMP). Throws `RangeError` on an invalid date. */
export const formatTimestamp = (d: Date): string => `${d.toISOString().slice(0, 19)}Z`;

/**
 * A PDF attachment object (an `EmbeddedDocumentBinaryObject`) plus the digest the send receipt
 * reports for the same bytes.
 */
export function pdfAttachment(bytes: Uint8Array, filename: string): {
  /** the attachment object for the document */
  object: EmbeddedDocumentBinaryObject;
  /** hex SHA-256 of `bytes` */
  sha256: string;
  /** byte length of `bytes` */
  size: number;
} {
  return { object: { filename, mimeCode: 'application/pdf', value: Buffer.from(bytes).toString('base64') }, sha256: sha256(bytes), size: bytes.length };
}

/** `value` with spaces and dashes removed, for postal zones, account numbers and organisation numbers (FR-038). */
export const digitsOnly = (value: string): string => value.replace(/[\s-]/g, '');
