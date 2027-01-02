import type { DatabaseSync } from "node:sqlite";
import {
  EvidenceStore,
  GENESIS_EVENT,
  GENESIS_PAYLOAD,
  GENESIS_PREV_HASH,
  HASH_VERSION,
  computeHash,
  type EvidenceRecord,
} from "./store";
import { canonical } from "./canonical";

function timestampNow(now = new Date()): string {
  return now.toISOString();
}

/**
 * Hash-chained evidence for one organization, stored as rows instead of JSONL.
 * The hash inputs match the file store, so verify-chain still walks the same
 * canonical records.
 */
export class SqliteEvidenceStore extends EvidenceStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly orgId: string,
  ) {
    super("");
  }

  protected readAllSync(): EvidenceRecord[] {
    const rows = this.db
      .prepare(
        `SELECT seq, event_type, claim_id, payload, prev_hash, entry_hash, hash_version, created_at
         FROM evidence WHERE org_id = ? ORDER BY seq ASC`,
      )
      .all(this.orgId) as {
      seq: number;
      event_type: string;
      claim_id: string | null;
      payload: string;
      prev_hash: string;
      entry_hash: string;
      hash_version: number;
      created_at: string;
    }[];
    return rows.map((row) => ({
      seq: row.seq,
      eventType: row.event_type,
      claimId: row.claim_id,
      payload: JSON.parse(row.payload) as Record<string, unknown>,
      prevHash: row.prev_hash,
      entryHash: row.entry_hash,
      hashVersion: row.hash_version,
      createdAt: row.created_at,
    }));
  }

  protected writeAllSync(records: EvidenceRecord[]): void {
    this.db.exec("BEGIN");
    try {
      this.db.prepare("DELETE FROM evidence WHERE org_id = ?").run(this.orgId);
      const insert = this.db.prepare(
        `INSERT INTO evidence
          (org_id, seq, event_type, claim_id, payload, prev_hash, entry_hash, hash_version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const record of records) {
        insert.run(
          this.orgId,
          record.seq,
          record.eventType,
          record.claimId,
          JSON.stringify(record.payload),
          record.prevHash,
          record.entryHash,
          record.hashVersion,
          record.createdAt,
        );
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Used only if a caller constructs a genesis row outside append. */
  makeGenesis(): EvidenceRecord {
    const createdAt = timestampNow();
    const payload = canonical(GENESIS_PAYLOAD) as Record<string, unknown>;
    const fields = {
      seq: 0,
      eventType: GENESIS_EVENT,
      claimId: null,
      payload,
      prevHash: GENESIS_PREV_HASH,
      createdAt,
      hashVersion: HASH_VERSION,
    };
    return { ...fields, entryHash: computeHash(fields) };
  }
}
