import type { CaseFile } from "../lib/types";

export function highValueThreshold(): number {
  const raw = process.env.RECOVERY_DESK_HIGH_VALUE_NET;
  if (!raw) return 10_000;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 10_000;
}

export function signOffReasons(file: CaseFile): string[] {
  if (file.decision !== "release") return [];
  const reasons: string[] = [];
  if (file.filingReview) {
    reasons.push("file-or-toll flag: fewer than 30 days remain before the lawsuit deadline");
  } else if (file.urgent) {
    reasons.push("flagged: the clock is inside 60 days");
  }
  const threshold = highValueThreshold();
  if (file.quantum.net >= threshold) {
    reasons.push(
      `high-value: net recovery ${file.quantum.net.toFixed(2)} is at or above the ${threshold.toFixed(2)} review threshold`,
    );
  }
  return reasons;
}
