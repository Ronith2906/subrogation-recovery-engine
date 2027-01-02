import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { newId } from "../db/sqlite";
import { pilotUploadDir } from "../lib/mode";
import { TrustRefusal } from "../trust/types";

const ALLOWED = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_BYTES = 10 * 1024 * 1024;

export interface DocumentMeta {
  id: string;
  claimId: string;
  filename: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  uploadedBy: string;
  createdAt: string;
}

export function listDocuments(db: DatabaseSync, orgId: string, claimId: string): DocumentMeta[] {
  const rows = db
    .prepare(
      `SELECT id, claim_id, filename, content_type, byte_size, sha256, uploaded_by, created_at
       FROM documents WHERE org_id = ? AND claim_id = ? ORDER BY created_at`,
    )
    .all(orgId, claimId) as {
    id: string;
    claim_id: string;
    filename: string;
    content_type: string;
    byte_size: number;
    sha256: string;
    uploaded_by: string;
    created_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    claimId: row.claim_id,
    filename: row.filename,
    contentType: row.content_type,
    byteSize: row.byte_size,
    sha256: row.sha256,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  }));
}

export function claimIdFromDocumentName(filename: string): { claimId: string; filename: string } | null {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const split = base.indexOf("__");
  if (split <= 0) return null;
  return { claimId: base.slice(0, split), filename: base.slice(split + 2) };
}

export function saveDocument(
  db: DatabaseSync,
  orgId: string,
  claimId: string,
  uploadedBy: string,
  file: { name: string; type: string; bytes: Buffer },
): DocumentMeta {
  if (!ALLOWED.has(file.type)) {
    throw new TrustRefusal(422, `${file.name}: only PDF and image files (JPEG, PNG, WebP, GIF) can be stored.`);
  }
  if (file.bytes.length === 0) {
    throw new TrustRefusal(422, `${file.name}: the file is empty.`);
  }
  if (file.bytes.length > MAX_BYTES) {
    throw new TrustRefusal(422, `${file.name}: files must be 10 MB or smaller.`);
  }
  const id = newId("doc");
  const sha256 = createHash("sha256").update(file.bytes).digest("hex");
  const dir = join(pilotUploadDir(), orgId, claimId);
  mkdirSync(dir, { recursive: true });
  const storedPath = join(dir, `${id}-${file.name.replaceAll(/[^A-Za-z0-9._-]/g, "_")}`);
  writeFileSync(storedPath, file.bytes);
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO documents
      (id, org_id, claim_id, filename, content_type, byte_size, sha256, stored_path, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, orgId, claimId, file.name, file.type, file.bytes.length, sha256, storedPath, uploadedBy, createdAt);
  return {
    id,
    claimId,
    filename: file.name,
    contentType: file.type,
    byteSize: file.bytes.length,
    sha256,
    uploadedBy,
    createdAt,
  };
}
