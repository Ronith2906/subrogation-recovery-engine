import type { DatabaseSync } from "node:sqlite";
import { claimsForClock, getClaim as getDemoClaim } from "./claims";
import { pilotMode } from "./mode";
import type { Claim } from "./types";

export function parseClaimBody(body: string): Claim {
  return JSON.parse(body) as Claim;
}

export function listClaims(
  asOf: string,
  orgId?: string,
  db?: DatabaseSync,
): Claim[] {
  if (!pilotMode()) return claimsForClock(asOf);
  if (!orgId || !db) return [];
  const rows = db
    .prepare("SELECT body FROM claims WHERE org_id = ? ORDER BY id")
    .all(orgId) as { body: string }[];
  return rows.map((row) => parseClaimBody(row.body));
}

export function loadClaim(
  id: string,
  asOf: string,
  orgId?: string,
  db?: DatabaseSync,
): Claim | undefined {
  if (!pilotMode()) return getDemoClaim(id, asOf);
  if (!orgId || !db) return undefined;
  const row = db
    .prepare("SELECT body FROM claims WHERE org_id = ? AND id = ?")
    .get(orgId, id) as { body: string } | undefined;
  return row ? parseClaimBody(row.body) : undefined;
}

export function saveClaim(db: DatabaseSync, orgId: string, claim: Claim): void {
  db.prepare(
    `INSERT INTO claims (org_id, id, body, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(org_id, id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
  ).run(orgId, claim.id, JSON.stringify(claim), new Date().toISOString());
}
