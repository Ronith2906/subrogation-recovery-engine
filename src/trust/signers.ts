import type { TrustActor } from "./types";

export interface RecordedSignOff {
  actor: TrustActor;
  action: "approve" | "reject";
  rationale: string | null;
  signedAt: string;
  seq: number;
}

const ROLE_AUTHORITY: Record<string, number> = {
  examiner: 1,
  reviewer: 2,
  approver: 2,
  admin: 3,
};

/** Higher number is higher authority. Unknown engine roles sit with a reviewer. */
export function authorityOf(role: string | undefined): number {
  if (!role) return 2;
  const key = role.trim().toLowerCase();
  if (key in ROLE_AUTHORITY) return ROLE_AUTHORITY[key];
  if (key.includes("admin") || key.includes("manager") || key.includes("officer")) {
    return 3;
  }
  if (key.includes("examiner") || key.includes("reviewer") || key.includes("approver")) {
    return 2;
  }
  return 2;
}

function timeOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Credit the highest-authority person who signed. If several share that
 * authority, credit the one who signed last.
 */
export function creditedSignOff(
  signoffs: RecordedSignOff[],
): RecordedSignOff | null {
  if (signoffs.length === 0) return null;
  return [...signoffs].sort((a, b) => {
    const byAuthority =
      authorityOf(b.actor.deskRole ?? b.actor.role) -
      authorityOf(a.actor.deskRole ?? a.actor.role);
    if (byAuthority !== 0) return byAuthority;
    const byTime = timeOf(b.signedAt) - timeOf(a.signedAt);
    if (byTime !== 0) return byTime;
    return b.seq - a.seq;
  })[0];
}
