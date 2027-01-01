import { engineConfigured } from "./engine";
import { LocalTrustLayer } from "./local";
import { inspectRecords, MemoryEvidenceStore, type EvidenceRecord } from "./store";
import { TrustRefusal } from "./types";

/** The most records a browser may send back. The demo resets past this. */
export const BROWSER_LOG_LIMIT = 300;

/**
 * Browser mode keeps the decision log in the visitor's own browser and sends it
 * with every trust call. It is for the public demo only: anyone can rewrite a
 * log they hold, so it is not evidence. Set RECOVERY_DESK_TRUST_STORE=browser,
 * or deploy to Vercel without the compliance engine (RECOVERY_DESK_TRUST_STORE=file
 * turns it off there).
 */
export function browserLogEnabled(): boolean {
  if (engineConfigured()) return false;
  const mode = process.env.RECOVERY_DESK_TRUST_STORE;
  if (mode === "browser") return true;
  if (mode === "file") return false;
  return Boolean(process.env.VERCEL);
}

export class BrowserLogRefusal extends TrustRefusal {
  readonly resetLog = true;
}

function isRecord(value: unknown): value is EvidenceRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.seq === "number" &&
    typeof record.eventType === "string" &&
    (record.claimId === null || typeof record.claimId === "string") &&
    !!record.payload &&
    typeof record.payload === "object" &&
    !Array.isArray(record.payload) &&
    typeof record.prevHash === "string" &&
    typeof record.entryHash === "string" &&
    typeof record.hashVersion === "number" &&
    typeof record.createdAt === "string"
  );
}

/** Checks the log a browser sent. An empty or missing log starts a new chain. */
export function loadBrowserLog(value: unknown): EvidenceRecord[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new BrowserLogRefusal(422, "The decision log saved in this browser is not a list.");
  }
  if (value.length === 0) return [];
  if (value.length > BROWSER_LOG_LIMIT) {
    throw new BrowserLogRefusal(413, "The decision log saved in this browser is full.");
  }
  if (!value.every(isRecord)) {
    throw new BrowserLogRefusal(422, "The decision log saved in this browser is damaged.");
  }
  const report = inspectRecords(value);
  if (!report.valid) {
    throw new BrowserLogRefusal(
      409,
      `The decision log saved in this browser failed its hash check: ${report.problem}.`,
    );
  }
  return value;
}

export function browserLayer(value: unknown): {
  layer: LocalTrustLayer;
  store: MemoryEvidenceStore;
} {
  const store = new MemoryEvidenceStore(loadBrowserLog(value));
  return { layer: new LocalTrustLayer(store), store };
}
