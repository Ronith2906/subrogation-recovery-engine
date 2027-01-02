import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openDatabase } from "../db/sqlite.ts";
import { SqliteEvidenceStore } from "../trust/sqlite-store.ts";
import { TrustRefusal } from "../trust/types.ts";
import { ensureApprovedLetter, transitionLetter } from "./lifecycle.ts";

const examiner = { id: "usr_ex", name: "Desk Examiner", role: "examiner" as const, orgId: "org-a" };

test("letter transitions are recorded and illegal jumps are refused", async () => {
  const db = openDatabase(join(mkdtempSync(join(tmpdir(), "recovery-letter-")), "pilot.db"));
  const store = new SqliteEvidenceStore(db, "org-a");
  ensureApprovedLetter(db, "org-a", "CLM-1001", "6920.00");
  const sent = await transitionLetter(db, store, "org-a", examiner, {
    claimId: "CLM-1001",
    to: "sent",
    note: "Examiner mailed it from the carrier's own system.",
    demandAmount: "6920.00",
  });
  assert.equal(sent.state, "sent");
  await assert.rejects(
    () =>
      transitionLetter(db, store, "org-a", examiner, {
        claimId: "CLM-1001",
        to: "payment_full",
        note: "Too soon",
        amount: "6920",
        demandAmount: "6920.00",
      }),
    (error: unknown) => error instanceof TrustRefusal && error.status === 422,
  );
  await transitionLetter(db, store, "org-a", examiner, {
    claimId: "CLM-1001",
    to: "response_received",
    note: "Carrier asked for photos.",
    demandAmount: "6920.00",
  });
  const partial = await transitionLetter(db, store, "org-a", examiner, {
    claimId: "CLM-1001",
    to: "payment_partial",
    note: "First check.",
    amount: "2000",
    demandAmount: "6920.00",
  });
  assert.equal(partial.paidAmount, "2000.00");
  const records = await store.entriesFor("CLM-1001");
  assert.equal(records.filter((record) => record.eventType === "letter_transition").length, 3);
  assert.equal((await store.inspect()).valid, true);
});
