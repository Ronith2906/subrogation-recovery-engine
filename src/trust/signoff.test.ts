import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DEMO_AS_OF } from "../lib/format.ts";
import { actorFromToken, DEMO_EXAMINER_TOKEN, DEMO_REVIEWER_TOKEN } from "./auth.ts";
import { LocalTrustLayer } from "./local.ts";
import { EvidenceStore } from "./store.ts";
import { TrustRefusal } from "./types.ts";

function layer(): LocalTrustLayer {
  const dir = mkdtempSync(join(tmpdir(), "recovery-signoff-"));
  return new LocalTrustLayer(new EvidenceStore(join(dir, "evidence.jsonl")));
}

const examiner = actorFromToken(DEMO_EXAMINER_TOKEN);
const reviewer = actorFromToken(DEMO_REVIEWER_TOKEN);

test("CLM-20115 goes to the sign-off queue and is not final until approved", async () => {
  const trust = layer();
  const decided = await trust.decide({
    claimId: "CLM-20115",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  assert.equal(decided.caseFile.decision, "release");
  assert.equal(decided.trust.latest?.requiresSignOff, true);
  assert.equal(decided.trust.latest?.signOffStatus, "pending");
  assert.equal(decided.trust.latest?.final, false);
  assert.match(
    decided.caseFile.demand?.paragraphs[0] ?? "",
    /waiting on examiner sign-off/,
  );
  const queue = await trust.listQueue();
  assert.equal(queue.some((item) => item.claimId === "CLM-20115"), true);

  const approved = await trust.signOff({
    claimId: "CLM-20115",
    actor: reviewer,
    action: "approve",
    decisionHash: decided.trust.latest!.decisionHash,
    rationale: "Deadline checked. File or toll.",
  });
  assert.equal(approved.trust.latest?.signOffStatus, "approved");
  assert.equal(approved.trust.latest?.final, true);
  assert.equal((await trust.listQueue()).length, 0);
  assert.equal((await trust.verifyChain()).valid, true);
});

test("the actor who built the case cannot approve it", async () => {
  const trust = layer();
  const decided = await trust.decide({
    claimId: "CLM-19550",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  assert.equal(decided.trust.latest?.requiresSignOff, true);
  await assert.rejects(
    () =>
      trust.signOff({
        claimId: "CLM-19550",
        actor: { ...examiner, role: "reviewer" },
        action: "approve",
        decisionHash: decided.trust.latest!.decisionHash,
        rationale: "Self approval",
      }),
    (error: unknown) =>
      error instanceof TrustRefusal &&
      error.status === 403 &&
      /cannot approve/.test(error.message),
  );
});

test("an approval bound to a stale decision hash is refused", async () => {
  const trust = layer();
  const first = await trust.decide({
    claimId: "CLM-20115",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  const second = await trust.decide({
    claimId: "CLM-20115",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  assert.notEqual(first.trust.latest?.decisionHash, second.trust.latest?.decisionHash);
  await assert.rejects(
    () =>
      trust.signOff({
        claimId: "CLM-20115",
        actor: reviewer,
        action: "approve",
        decisionHash: first.trust.latest!.decisionHash,
        rationale: "Approving an old hash",
      }),
    (error: unknown) =>
      error instanceof TrustRefusal &&
      error.status === 409 &&
      /does not match/.test(error.message),
  );
});

test("a modest unflagged release does not wait on sign-off", async () => {
  const trust = layer();
  const decided = await trust.decide({
    claimId: "CLM-18442",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  assert.equal(decided.caseFile.decision, "release");
  assert.equal(decided.trust.latest?.requiresSignOff, false);
  assert.equal(decided.trust.latest?.final, true);
});

test("examiner tokens cannot sign off", async () => {
  const trust = layer();
  const decided = await trust.decide({
    claimId: "CLM-20115",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  await assert.rejects(
    () =>
      trust.signOff({
        claimId: "CLM-20115",
        actor: examiner,
        action: "approve",
        decisionHash: decided.trust.latest!.decisionHash,
        rationale: "Examiner trying to sign",
      }),
    (error: unknown) => error instanceof TrustRefusal && error.status === 403,
  );
});
