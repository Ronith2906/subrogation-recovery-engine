import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openDatabase } from "../db/sqlite.ts";
import { TrustRefusal } from "../trust/types.ts";
import {
  actorFromUser,
  bootstrapPilot,
  createUser,
  listUsers,
  login,
  userFromSession,
} from "./accounts.ts";

function withPilotEnv(fn: () => void) {
  const previous = {
    email: process.env.RECOVERY_DESK_ADMIN_EMAIL,
    password: process.env.RECOVERY_DESK_ADMIN_PASSWORD,
    org: process.env.RECOVERY_DESK_ORG_NAME,
  };
  process.env.RECOVERY_DESK_ADMIN_EMAIL = "admin@carrier.test";
  process.env.RECOVERY_DESK_ADMIN_PASSWORD = "pilot-pass-1";
  process.env.RECOVERY_DESK_ORG_NAME = "Northline Pilot";
  try {
    fn();
  } finally {
    if (previous.email === undefined) delete process.env.RECOVERY_DESK_ADMIN_EMAIL;
    else process.env.RECOVERY_DESK_ADMIN_EMAIL = previous.email;
    if (previous.password === undefined) delete process.env.RECOVERY_DESK_ADMIN_PASSWORD;
    else process.env.RECOVERY_DESK_ADMIN_PASSWORD = previous.password;
    if (previous.org === undefined) delete process.env.RECOVERY_DESK_ORG_NAME;
    else process.env.RECOVERY_DESK_ORG_NAME = previous.org;
  }
}

test("pilot bootstrap creates one admin and login opens a session", () => {
  withPilotEnv(() => {
    const db = openDatabase(join(mkdtempSync(join(tmpdir(), "recovery-auth-")), "pilot.db"));
    bootstrapPilot(db);
    bootstrapPilot(db);
    const users = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
    assert.equal(users.n, 1);
    const session = login(db, "admin@carrier.test", "pilot-pass-1");
    assert.equal(session.user.role, "admin");
    assert.equal(userFromSession(db, session.token)?.email, "admin@carrier.test");
    assert.throws(() => login(db, "admin@carrier.test", "wrong-password"), TrustRefusal);
  });
});

test("an admin can add a reviewer in the same organization only", () => {
  withPilotEnv(() => {
    const db = openDatabase(join(mkdtempSync(join(tmpdir(), "recovery-auth-")), "pilot.db"));
    bootstrapPilot(db);
    const admin = login(db, "admin@carrier.test", "pilot-pass-1").user;
    const reviewer = createUser(db, actorFromUser(admin), {
      email: "rae@carrier.test",
      name: "Rae Reviewer",
      role: "reviewer",
      password: "reviewer-pass",
    });
    assert.equal(reviewer.orgId, admin.orgId);
    assert.equal(listUsers(db, admin.orgId).length, 2);
    assert.throws(
      () =>
        createUser(
          db,
          { id: reviewer.id, name: reviewer.name, role: "reviewer", orgId: reviewer.orgId },
          { email: "x@carrier.test", name: "X", role: "examiner", password: "examiner-pass" },
        ),
      (error: unknown) => error instanceof TrustRefusal && error.status === 403,
    );
  });
});
