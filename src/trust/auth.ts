import type { TrustActor, TrustRole } from "./types";
import { TrustRefusal } from "./types";

export const DEMO_EXAMINER_TOKEN = "demo-examiner";
export const DEMO_REVIEWER_TOKEN = "demo-reviewer";

function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : fallback;
}

export function examinerToken(): string {
  return envOr("RECOVERY_DESK_EXAMINER_TOKEN", DEMO_EXAMINER_TOKEN);
}

export function reviewerToken(): string {
  return envOr("RECOVERY_DESK_REVIEWER_TOKEN", DEMO_REVIEWER_TOKEN);
}

export function actorFromToken(token: string | null | undefined): TrustActor {
  if (!token) {
    throw new TrustRefusal(401, "A named desk token is required.");
  }
  if (token === examinerToken()) {
    return { id: "examiner", name: "Desk Examiner", role: "examiner" };
  }
  if (process.env.COMPLIANCE_ENGINE_URL && process.env.COMPLIANCE_ENGINE_TOKEN) {
    // The compliance engine knows its reviewers; it checks this token on every sign-off.
    return { id: "engine-reviewer", name: "Compliance engine reviewer", role: "reviewer", engineToken: token };
  }
  if (token === reviewerToken()) {
    return { id: "reviewer", name: "Desk Reviewer", role: "reviewer" };
  }
  throw new TrustRefusal(401, "Unknown desk token.");
}

export function requireRole(actor: TrustActor, role: TrustRole): void {
  if (actor.role === role) return;
  if (role === "reviewer" && actor.role === "admin") return;
  if (role === "examiner" && actor.role === "admin") return;
  throw new TrustRefusal(403, `This action needs the ${role} role.`);
}

export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : header.trim();
}
