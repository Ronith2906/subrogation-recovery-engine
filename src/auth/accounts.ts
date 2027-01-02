import type { DatabaseSync } from "node:sqlite";
import { newId } from "../db/sqlite";
import type { TrustActor, TrustRole } from "../trust/types";
import { TrustRefusal } from "../trust/types";
import { hashPassword, hashToken, verifyPassword } from "./password";

export const SESSION_COOKIE = "recovery_desk_session";
const SESSION_DAYS = 7;

export interface OrgUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  role: TrustRole;
}

function asRole(value: string): TrustRole {
  if (value === "examiner" || value === "reviewer" || value === "admin") return value;
  throw new TrustRefusal(500, "stored user role is not valid");
}

export function actorFromUser(user: OrgUser): TrustActor {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    deskRole: user.role,
    orgId: user.orgId,
  };
}

export function bootstrapPilot(db: DatabaseSync): void {
  const count = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
  if (count.n > 0) return;
  const email = process.env.RECOVERY_DESK_ADMIN_EMAIL?.trim();
  const password = process.env.RECOVERY_DESK_ADMIN_PASSWORD ?? "";
  const orgName = process.env.RECOVERY_DESK_ORG_NAME?.trim() || "Pilot carrier";
  if (!email || password.length < 10) {
    throw new TrustRefusal(
      500,
      "Pilot mode needs RECOVERY_DESK_ADMIN_EMAIL and RECOVERY_DESK_ADMIN_PASSWORD (at least 10 characters) to create the first admin.",
    );
  }
  const now = new Date().toISOString();
  const orgId = newId("org");
  const userId = newId("usr");
  db.prepare("INSERT INTO organizations (id, name, created_at) VALUES (?, ?, ?)").run(
    orgId,
    orgName,
    now,
  );
  db.prepare(
    `INSERT INTO users (id, org_id, email, name, role, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(userId, orgId, email.toLowerCase(), "Pilot Admin", "admin", hashPassword(password), now);
}

export function findUserByEmail(db: DatabaseSync, email: string): (OrgUser & { passwordHash: string }) | null {
  const row = db
    .prepare(
      `SELECT id, org_id, email, name, role, password_hash FROM users WHERE email = ?`,
    )
    .get(email.trim().toLowerCase()) as
    | {
        id: string;
        org_id: string;
        email: string;
        name: string;
        role: string;
        password_hash: string;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    orgId: row.org_id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
    passwordHash: row.password_hash,
  };
}

export function login(
  db: DatabaseSync,
  email: string,
  password: string,
): { token: string; user: OrgUser } {
  const user = findUserByEmail(db, email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new TrustRefusal(401, "Email or password is wrong.");
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
  ).run(newId("ses"), user.id, hashToken(token), expires);
  return {
    token,
    user: { id: user.id, orgId: user.orgId, email: user.email, name: user.name, role: user.role },
  };
}

export function logout(db: DatabaseSync, token: string | undefined): void {
  if (!token) return;
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export function userFromSession(db: DatabaseSync, token: string | undefined): OrgUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT users.id, users.org_id, users.email, users.name, users.role, sessions.expires_at
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ?`,
    )
    .get(hashToken(token)) as
    | {
        id: string;
        org_id: string;
        email: string;
        name: string;
        role: string;
        expires_at: string;
      }
    | undefined;
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }
  return {
    id: row.id,
    orgId: row.org_id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
  };
}

export function listUsers(db: DatabaseSync, orgId: string): OrgUser[] {
  const rows = db
    .prepare(`SELECT id, org_id, email, name, role FROM users WHERE org_id = ? ORDER BY name`)
    .all(orgId) as { id: string; org_id: string; email: string; name: string; role: string }[];
  return rows.map((row) => ({
    id: row.id,
    orgId: row.org_id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
  }));
}

export function createUser(
  db: DatabaseSync,
  actor: TrustActor,
  input: { email: string; name: string; role: string; password: string },
): OrgUser {
  if (actor.role !== "admin" || !actor.orgId) {
    throw new TrustRefusal(403, "Only an admin can add people to this organization.");
  }
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!email || !email.includes("@")) {
    throw new TrustRefusal(422, "A work email is required.");
  }
  if (!name) throw new TrustRefusal(422, "A name is required.");
  if (input.password.length < 10) {
    throw new TrustRefusal(422, "Password must be at least 10 characters.");
  }
  const role = asRole(input.role);
  const existing = db
    .prepare("SELECT id FROM users WHERE org_id = ? AND email = ?")
    .get(actor.orgId, email);
  if (existing) throw new TrustRefusal(409, "That email is already on this organization.");
  const id = newId("usr");
  db.prepare(
    `INSERT INTO users (id, org_id, email, name, role, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, actor.orgId, email, name, role, hashPassword(input.password), new Date().toISOString());
  return { id, orgId: actor.orgId, email, name, role };
}

export function requirePilotUser(db: DatabaseSync, token: string | undefined): OrgUser {
  bootstrapPilot(db);
  const user = userFromSession(db, token);
  if (!user) throw new TrustRefusal(401, "Sign in to open this organization's desk.");
  return user;
}
