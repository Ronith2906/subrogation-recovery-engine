export const DEMO_AS_OF = "2026-11-17";
export const DEMO_AS_OF_LABEL = "November 17, 2026";

/** Demo clock date. Live deadlines use `getAsOf()`, which defaults to today. */
export const AS_OF = DEMO_AS_OF;
export const AS_OF_LABEL = DEMO_AS_OF_LABEL;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function envValue(name: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

function envFlagOn(name: string): boolean {
  const value = envValue(name)?.toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function todayUtcIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function parseIsoDate(
  iso: string,
): { year: number; month: number; day: number } | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isIsoDateFormat(iso: string): boolean {
  return ISO_DATE.test(iso);
}

/**
 * Desk clock. Defaults to today's UTC date.
 * Opt in to the November 17, 2026 demo clock with
 * `RECOVERY_DESK_DEMO_CLOCK=1` or pin any date with `RECOVERY_DESK_AS_OF`.
 * `NEXT_PUBLIC_` aliases exist so the client desk can read the same setting.
 */
export function getAsOf(): string {
  const pinned =
    envValue("RECOVERY_DESK_AS_OF") ??
    envValue("NEXT_PUBLIC_RECOVERY_DESK_AS_OF");
  if (pinned && parseIsoDate(pinned)) return pinned;

  if (
    envFlagOn("RECOVERY_DESK_DEMO_CLOCK") ||
    envFlagOn("NEXT_PUBLIC_RECOVERY_DESK_DEMO_CLOCK")
  ) {
    return DEMO_AS_OF;
  }

  return todayUtcIso();
}

export function asOfLabel(iso = getAsOf()): string {
  return longDate(iso);
}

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
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  return new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12),
  ).toLocaleDateString("en-US", {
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
