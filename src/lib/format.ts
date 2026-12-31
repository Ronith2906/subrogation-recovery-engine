export const AS_OF = "2026-11-17";
export const AS_OF_LABEL = "November 17, 2026";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function money(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(n);
}

export function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function score(n: number): string {
  return n.toFixed(2);
}

export function decisionLabel(decision: "release" | "hold" | "close"): string {
  if (decision === "release") return "Release";
  if (decision === "hold") return "Hold";
  return "Close";
}
