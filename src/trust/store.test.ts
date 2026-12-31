import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { EvidenceError } from "./canonical.ts";
import { EvidenceStore } from "./store.ts";

function tempStore(): { store: EvidenceStore; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "recovery-evidence-"));
  const path = join(dir, "evidence.jsonl");
  return { store: new EvidenceStore(path), path };
}

test("the evidence chain stays intact after several hashed records", async () => {
  const { store } = tempStore();
  await store.append("desk_decided", { claimId: "CLM-18442", n: 1 }, "CLM-18442");
  await store.append("desk_decided", { claimId: "CLM-20115", n: 2 }, "CLM-20115");
  const report = await store.inspect();
  assert.equal(report.valid, true);
  assert.equal(report.entriesChecked, 3);
  assert.equal(report.headSeq, 2);
  assert.equal(await store.verifyChain(), true);
});

test("tampering with a stored payload is detected", async () => {
  const { store, path } = tempStore();
  await store.append("desk_decided", { claimId: "CLM-18442", decision: "release" }, "CLM-18442");
  const lines = readFileSync(path, "utf8").trim().split("\n");
  const record = JSON.parse(lines[1]) as { payload: { decision: string } };
  record.payload.decision = "close";
  lines[1] = JSON.stringify(record);
  writeFileSync(path, `${lines.join("\n")}\n`);
  const report = await store.inspect();
  assert.equal(report.valid, false);
  assert.equal(report.firstBadSeq, 1);
  assert.match(report.problem ?? "", /hash/);
});

test("a deleted middle record is detected", async () => {
  const { store, path } = tempStore();
  await store.append("a", { i: 1 }, "CLM-1");
  await store.append("b", { i: 2 }, "CLM-2");
  const lines = readFileSync(path, "utf8").trim().split("\n");
  writeFileSync(path, `${lines[0]}\n${lines[2]}\n`);
  const report = await store.inspect();
  assert.equal(report.valid, false);
  assert.equal(report.problem, "entry is missing");
});

test("floats are refused in evidence payloads", async () => {
  const { store } = tempStore();
  await assert.rejects(
    () => store.append("desk_decided", { liability: 0.96 }, "CLM-18442"),
    (error: unknown) =>
      error instanceof EvidenceError && /floats are refused/.test(error.message),
  );
});
