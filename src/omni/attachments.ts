// Attachment digests for the send receipt, send errors and the size refusal (FR-009, FR-042, research R19).
import { createHash } from 'node:crypto';
import type { AttachmentDigest } from '../types/omni.js';

/** Lowercase hex SHA-256 of `bytes`. */
export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/**
 * Digest of every `embeddedDocumentBinaryObject` with a string `value` under `v`, in document
 * order; `size` is the decoded byte count. Never throws on any JSON-shaped input.
 */
export function attachmentDigests(v: unknown, out: AttachmentDigest[] = []): AttachmentDigest[] {
  if (typeof v !== 'object' || v === null) return out;
  for (const [k, x] of Object.entries(v)) {
    const value: unknown = (x as { value?: unknown } | null)?.value;
    if (k === 'embeddedDocumentBinaryObject' && typeof value === 'string') {
      const bytes = Buffer.from(value, 'base64');
      const filename: unknown = (x as { filename?: unknown }).filename;
      out.push({ filename: typeof filename === 'string' ? filename : '', sha256: sha256(bytes), size: bytes.length });
    } else attachmentDigests(x, out);
  }
  return out;
}
