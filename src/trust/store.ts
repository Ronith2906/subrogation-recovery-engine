import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { canonical, canonicalJson, EvidenceError } from "./canonical";

export const HASH_VERSION = 1;
export const GENESIS_EVENT = "genesis";
export const GENESIS_PREV_HASH = "0".repeat(64);
export const GENESIS_PAYLOAD = { chain: "recovery-desk" };

export interface EvidenceRecord {
  seq: number;
  eventType: string;
  claimId: string | null;
  payload: Record<string, unknown>;
  prevHash: string;
  entryHash: string;
  hashVersion: number;
  createdAt: string;
}

export interface ChainReport {
  valid: boolean;
  entriesChecked: number;
  genesisHash: string | null;
  headSeq: number | null;
  headHash: string | null;
  firstBadSeq: number | null;
  problem: string | null;
}

export function defaultEvidencePath(): string {
  return (
    process.env.RECOVERY_DESK_EVIDENCE_PATH ??
    `${process.cwd()}/data/evidence.jsonl`
  );
}

export function computeHash(record: {
  seq: number;
  eventType: string;
  claimId: string | null;
  payload: Record<string, unknown>;
  prevHash: string;
  createdAt: string;
  hashVersion: number;
}): string {
  const body = canonicalJson({
    seq: record.seq,
    event_type: record.eventType,
    claim_id: record.claimId,
    payload: record.payload,
    prev_hash: record.prevHash,
    created_at: record.createdAt,
    hash_version: record.hashVersion,
  });
  return createHash("sha256").update(body).digest("hex");
}

function timestampNow(now = new Date()): string {
  return now.toISOString();
}

export class EvidenceStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly path = defaultEvidencePath()) {}

  private withLock<T>(fn: () => T): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  protected readAllSync(): EvidenceRecord[] {
    if (!existsSync(this.path)) return [];
    const text = readFileSync(this.path, "utf8");
    if (!text.trim()) return [];
    return text
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line, index) => {
        try {
          return JSON.parse(line) as EvidenceRecord;
        } catch {
          throw new EvidenceError(`evidence line ${index + 1} is not JSON`);
        }
      });
  }

  protected writeAllSync(records: EvidenceRecord[]): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const body = records.map((record) => JSON.stringify(record)).join("\n");
    writeFileSync(this.path, body.length > 0 ? `${body}\n` : "", "utf8");
  }

  private appendSync(
    eventType: string,
    payload: Record<string, unknown>,
    claimId: string | null,
  ): EvidenceRecord {
    let records = this.readAllSync();
    if (records.length === 0) {
      records = [this.makeRecord(0, GENESIS_EVENT, GENESIS_PAYLOAD, null, GENESIS_PREV_HASH)];
    }
    const head = records[records.length - 1];
    const entry = this.makeRecord(
      head.seq + 1,
      eventType,
      payload,
      claimId,
      head.entryHash,
    );
    records.push(entry);
    this.writeAllSync(records);
    return entry;
  }

  private makeRecord(
    seq: number,
    eventType: string,
    payload: Record<string, unknown>,
    claimId: string | null,
    prevHash: string,
  ): EvidenceRecord {
    const createdAt = timestampNow();
    const cleaned = canonical(payload) as Record<string, unknown>;
    const fields = {
      seq,
      eventType,
      claimId,
      payload: cleaned,
      prevHash,
      createdAt,
      hashVersion: HASH_VERSION,
    };
    return { ...fields, entryHash: computeHash(fields) };
  }

  init(): Promise<EvidenceRecord> {
    return this.withLock(() => {
      const records = this.readAllSync();
      if (records.length > 0) return records[0];
      const genesis = this.makeRecord(
        0,
        GENESIS_EVENT,
        GENESIS_PAYLOAD,
        null,
        GENESIS_PREV_HASH,
      );
      this.writeAllSync([genesis]);
      return genesis;
    });
  }

  append(
    eventType: string,
    payload: Record<string, unknown>,
    claimId: string | null = null,
  ): Promise<EvidenceRecord> {
    return this.withLock(() => this.appendSync(eventType, payload, claimId));
  }

  readAll(): Promise<EvidenceRecord[]> {
    return this.withLock(() => this.readAllSync());
  }

  entriesFor(claimId: string): Promise<EvidenceRecord[]> {
    return this.withLock(() =>
      this.readAllSync().filter((record) => record.claimId === claimId),
    );
  }

  inspect(): Promise<ChainReport> {
    return this.withLock(() => inspectRecords(this.readAllSync()));
  }

  verifyChain(): Promise<boolean> {
    return this.inspect().then((report) => report.valid);
  }
}

export function inspectRecords(records: EvidenceRecord[]): ChainReport {
  let genesisHash: string | null = null;
  let headSeq: number | null = null;
  let headHash: string | null = null;
  let count = 0;

  const bad = (seq: number, problem: string): ChainReport => ({
    valid: false,
    entriesChecked: count,
    genesisHash,
    headSeq,
    headHash,
    firstBadSeq: seq,
    problem,
  });

  if (records.length === 0) {
    return bad(0, "genesis entry is missing");
  }

  for (const record of records) {
    count += 1;
    if (record.seq !== count - 1) {
      return bad(count - 1, "entry is missing");
    }
    const expectedPrev = count === 1 ? GENESIS_PREV_HASH : headHash;
    if (record.prevHash !== expectedPrev) {
      return bad(record.seq, "previous hash does not match");
    }
    if (count === 1) {
      if (
        record.eventType !== GENESIS_EVENT ||
        canonicalJson(record.payload) !== canonicalJson(GENESIS_PAYLOAD)
      ) {
        return bad(record.seq, "genesis entry is not genuine");
      }
    }
    let expectedHash: string;
    try {
      expectedHash = computeHash(record);
    } catch {
      return bad(record.seq, "contents do not match the stored hash");
    }
    if (record.entryHash !== expectedHash) {
      return bad(record.seq, "contents do not match the stored hash");
    }
    genesisHash = genesisHash ?? record.entryHash;
    headSeq = record.seq;
    headHash = record.entryHash;
  }

  return {
    valid: true,
    entriesChecked: count,
    genesisHash,
    headSeq,
    headHash,
    firstBadSeq: null,
    problem: null,
  };
}

/**
 * A log held in memory for one request. The public demo uses it with a log
 * the visitor's own browser keeps, because a serverless host does not share
 * files between requests.
 */
export class MemoryEvidenceStore extends EvidenceStore {
  private entries: EvidenceRecord[];

  constructor(records: EvidenceRecord[] = []) {
    super("");
    this.entries = records.map((record) => ({ ...record }));
  }

  protected readAllSync(): EvidenceRecord[] {
    return this.entries.map((record) => ({ ...record }));
  }

  protected writeAllSync(records: EvidenceRecord[]): void {
    this.entries = records.map((record) => ({ ...record }));
  }

  snapshot(): EvidenceRecord[] {
    return this.readAllSync();
  }
}

let singleton: EvidenceStore | null = null;

export function getEvidenceStore(): EvidenceStore {
  if (!singleton || process.env.RECOVERY_DESK_EVIDENCE_PATH) {
    singleton = new EvidenceStore(defaultEvidencePath());
  }
  return singleton;
}

export function resetEvidenceStoreForTests(): void {
  singleton = null;
}
