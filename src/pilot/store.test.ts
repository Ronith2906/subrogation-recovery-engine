import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openDatabase } from "../db/sqlite.ts";
import { saveClaim, loadClaim, listClaims } from "../lib/book.ts";
import { claims } from "../lib/claims.ts";
import { SqliteEvidenceStore } from "../trust/sqlite-store.ts";

test("each organization's claims and evidence stay apart, and the hash chain still verifies", async () => {
  const previous = process.env.RECOVERY_DESK_MODE;
  process.env.RECOVERY_DESK_MODE = "pilot";
  try {
    const db = openDatabase(join(mkdtempSync(join(tmpdir(), "recovery-db-")), "pilot.db"));
    saveClaim(db, "org-a", claims[0]);
    saveClaim(db, "org-b", { ...claims[0], insured: "Other carrier insured" });
    assert.equal(loadClaim(claims[0].id, "2026-11-17", "org-a", db)?.insured, claims[0].insured);
    assert.equal(loadClaim(claims[0].id, "2026-11-17", "org-b", db)?.insured, "Other carrier insured");
    assert.equal(listClaims("2026-11-17", "org-a", db).length, 1);

    const a = new SqliteEvidenceStore(db, "org-a");
    const b = new SqliteEvidenceStore(db, "org-b");
    await a.append("desk_decided", { claimId: claims[0].id, n: 1 }, claims[0].id);
    await b.append("desk_decided", { claimId: claims[0].id, n: 2 }, claims[0].id);
    assert.equal((await a.inspect()).valid, true);
    assert.equal((await b.inspect()).valid, true);
    assert.equal((await a.readAll()).length, 2);
    assert.equal((await b.entriesFor(claims[0].id)).length, 1);
    assert.notEqual((await a.inspect()).headHash, (await b.inspect()).headHash);
  } finally {
    if (previous === undefined) delete process.env.RECOVERY_DESK_MODE;
    else process.env.RECOVERY_DESK_MODE = previous;
  }
});
