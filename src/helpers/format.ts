// Formatting helpers for send requests (FR-015, FR-038).
import { sha256 } from '../omni/attachments.js';

/** `YYYY-MM-DDTHH:mm:ssZ` in UTC, milliseconds dropped (D-OMNI-TIMESTAMP). Throws `RangeError` on an invalid date. */
export const formatTimestamp = (d: Date): string => `${d.toISOString().slice(0, 19)}Z`;

/**
 * A PDF attachment object (an `EmbeddedDocumentBinaryObject`) plus the digest the send receipt
 * reports for the same bytes.
 */
// The object type is spelled out: importing a type from the main entry makes the declaration
// build emit a shared `.d.ts` chunk, which the package layout does not allow.
export function pdfAttachment(bytes: Uint8Array, filename: string): { object: { filename: string; mimeCode: 'application/pdf'; value: string }; sha256: string; size: number } {
  return { object: { filename, mimeCode: 'application/pdf', value: Buffer.from(bytes).toString('base64') }, sha256: sha256(bytes), size: bytes.length };
}
