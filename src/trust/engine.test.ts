import assert from "node:assert/strict";
import { test } from "node:test";
import { getClaim } from "../lib/claims";
import { runCase } from "../lib/engine";
import { EngineTrustLayer, notesFor, proposalFor, viewFromReplay } from "./engine";

const AS_OF = "2026-12-31";
const examiner = { id: "examiner", name: "Desk Examiner", role: "examiner" as const };

function replayFor(status: string, sha: string) {
  return {
    document_id: "doc-1",
    document_status: status,
    evidence_valid: true,
    supervisor_decision_reproduced: true,
    engine_version: { original: "1.2.0" },
    timeline: [
      {
        seq: 1, event_type: "document_received", created_at: "t1", prev_hash: "0", entry_hash: "h1",
        payload: { sha256: sha, actor: { user_id: "u1", name: "Recovery Desk feed" }, source_values: { decision: "release" } },
      },
      {
        seq: 3, event_type: "intake_completed", created_at: "t3", prev_hash: "h2", entry_hash: "h3",
        payload: {
          model: "claude-test", prompt_version: "claim-intake-1", error: null,
          signals: { contractual_indemnity: { present: true, quote: "Section 12 of the lease" } },
          adverse_party: { name: "Hearth & Rye LLC", quote: "The tenant is Hearth & Rye LLC" },
          payment_proof: null,
          rejected: [{ item: "signal witness", reason: "quote not found in the claim notes" }],
        },
      },
      {
        seq: 4, event_type: "worker_completed", created_at: "t4", prev_hash: "h3", entry_hash: "h4",
        payload: { findings: [{ item: "signal adverse_admission", status: "compared", detail: { result: "unsupported" } }] },
      },
      {
        seq: 5, event_type: "supervisor_decided", created_at: "t5", prev_hash: "h4", entry_hash: "h5",
        payload: {
          decision: {
            status: status === "passed" ? "passed" : "escalated",
            assigned_to: status === "passed" ? [] : ["Recovery Examiner"],
            rules: [{
              rule_id: "SUBRO-UNSUPPORTED-SIGNAL", version: 1, condition: "unsupported_signal_count > 0",
              outcome: "governing", values: { unsupported_signal_count: 1 }, approver: "SEED DATA - NOT APPROVED",
            }],
            not_checked: [],
          },
        },
      },
    ],
    human_decisions: status === "passed" ? [] : [{
      assigned_to: "Recovery Examiner",
      status: status === "accepted" || status === "rejected" ? "decided" : "pending",
      decided_by: status === "accepted" || status === "rejected" ? "Rae Examiner" : null,
      decision: status === "accepted" ? "accepted" : status === "rejected" ? "rejected" : null,
      rationale: status === "accepted" ? "Read the lease" : status === "rejected" ? "Need the lease." : null,
      decided_at: null,
      reasons: [{ category: "rule", rule_id: "SUBRO-UNSUPPORTED-SIGNAL" }],
    }],
  };
}

const chain = { valid: true, entriesChecked: 5, genesisHash: "g", headSeq: 5, headHash: "h5", firstBadSeq: null, problem: null };

test("proposal sends the desk's numbers and signals in the engine's names", () => {
  const claim = getClaim("CLM-19550", AS_OF)!;
  const proposal = proposalFor(claim, runCase(claim, AS_OF));
  assert.equal(proposal.decision, "release");
  assert.equal(proposal.signals.contractual_indemnity, true);
  assert.equal(proposal.signals.adverse_admission, true);
  assert.equal("citation" in proposal.signals, false);
  assert.ok(Number.isInteger(proposal.days_to_deadline));
  assert.match(notesFor(claim), /Hearth & Rye/);
});

test("the view shows what the AI cited, what it could not, and the rule that fired", () => {
  const view = viewFromReplay("CLM-19550", AS_OF, replayFor("escalated", "sha-1"), chain, null);
  const latest = view.latest!;
  assert.equal(view.mode, "engine");
  assert.equal(latest.decisionHash, "sha-1");
  assert.equal(latest.signOffStatus, "pending");
  assert.equal(latest.final, false);
  assert.deepEqual(latest.ai?.assignedTo, ["Recovery Examiner"]);
  assert.equal(latest.checks[0].id, "SUBRO-UNSUPPORTED-SIGNAL");
  assert.equal(latest.checks[0].pass, false);
  const labels = latest.sourceQuotes.map((q) => q.label);
  assert.ok(labels.includes("AI cited: contractual indemnity"));
  assert.ok(labels.some((l) => l.startsWith("Desk scored adverse admission")));
  assert.ok(labels.includes("Rejected AI citation: signal witness"));
});

test("an accepted review reads as approved and final", () => {
  const latest = viewFromReplay("CLM-19550", AS_OF, replayFor("accepted", "sha-1"), chain, null).latest!;
  assert.equal(latest.signOffStatus, "approved");
  assert.equal(latest.final, true);
  assert.equal(latest.signedBy?.name, "Rae Examiner");
  assert.deepEqual(latest.signers.map((signer) => signer.name), ["Rae Examiner"]);
});

test("when several approvers sign, the panel credits the highest authority who signed last", () => {
  const replay = replayFor("accepted", "sha-1");
  replay.human_decisions = [
    {
      assigned_to: "Claims Manager",
      status: "decided",
      decided_by: "Morgan Manager",
      decision: "accepted",
      rationale: "Manager signed last",
      decided_at: "2026-12-02T00:00:00Z",
      reasons: [],
    },
    {
      assigned_to: "Recovery Examiner",
      status: "decided",
      decided_by: "Rae Examiner",
      decision: "accepted",
      rationale: "Examiner signed first",
      decided_at: "2026-12-01T00:00:00Z",
      reasons: [],
    },
  ];
  const latest = viewFromReplay("CLM-19550", AS_OF, replay, chain, null).latest!;
  assert.equal(latest.signedBy?.name, "Morgan Manager");
  assert.deepEqual(
    latest.signers.map((signer) => signer.name),
    ["Morgan Manager", "Rae Examiner"],
  );
});

function fakeEngine() {
  const calls: { path: string; token: string; body?: unknown }[] = [];
  let status = "escalated";
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace("http://engine", "");
    const token = String((init.headers as Record<string, string>).authorization).replace("Bearer ", "");
    calls.push({ path, token, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const json = (body: unknown, code = 200) => new Response(JSON.stringify(body), { status: code });
    if (path === "/verify-chain") return json({ valid: true, entries_checked: 5, head_seq: 5, head_hash: "h5" });
    if (path === "/claims/assess") return json({ status });
    if (path.startsWith("/claims/")) return json({ document_id: "doc-1" });
    if (path === "/replay/doc-1") return json(replayFor(status, "sha-1"));
    if (path.startsWith("/decisions?")) {
      return json({ items: [{ decision_id: "d1", document_id: "doc-1", filename: "claim:CLM-19550", reasons: [] }] });
    }
    if (path === "/decisions/d1") {
      const posted = init.body ? JSON.parse(String(init.body)) as { decision?: string } : {};
      status = posted.decision === "rejected" ? "rejected" : "accepted";
      return json({ ok: true });
    }
    return json({ detail: "not found" }, 404);
  }) as typeof fetch;
  return { calls, layer: new EngineTrustLayer("http://engine", "feed-token", fetcher) };
}

test("build the case sends the proposal with the desk's token and holds the demand as a draft", async () => {
  const { calls, layer } = fakeEngine();
  const result = await layer.decide({ claimId: "CLM-19550", actor: examiner, asOf: AS_OF });
  const assess = calls.find((c) => c.path === "/claims/assess")!;
  assert.equal(assess.token, "feed-token");
  assert.equal((assess.body as { claim_id: string }).claim_id, "CLM-19550");
  assert.equal(result.trust.latest?.signOffStatus, "pending");
  assert.match(result.caseFile.demand?.paragraphs[0] ?? "", /^DRAFT/);
});

test("sign-off goes to the engine with the reviewer's own token, bound to the file hash", async () => {
  const { calls, layer } = fakeEngine();
  await layer.decide({ claimId: "CLM-19550", actor: examiner, asOf: AS_OF });
  const reviewer = { id: "engine-reviewer", name: "Reviewer", role: "reviewer" as const, engineToken: "rae-token" };
  await assert.rejects(
    layer.signOff({ claimId: "CLM-19550", actor: reviewer, action: "approve", decisionHash: "stale", rationale: "ok" }),
    /does not match/,
  );
  const signed = await layer.signOff({
    claimId: "CLM-19550", actor: reviewer, action: "approve", decisionHash: "sha-1", rationale: "Read the lease",
  });
  const post = calls.find((c) => c.path === "/decisions/d1")!;
  assert.equal(post.token, "rae-token");
  assert.deepEqual(post.body, { decision: "accepted", rationale: "Read the lease", document_sha256: "sha-1" });
  assert.equal(signed.trust.latest?.signOffStatus, "approved");
});

test("a reviewer without an engine token cannot sign off", async () => {
  const { layer } = fakeEngine();
  await assert.rejects(
    layer.signOff({
      claimId: "CLM-19550", actor: { id: "r", name: "R", role: "reviewer" }, action: "approve", decisionHash: "sha-1", rationale: "x",
    }),
    /own compliance engine token/,
  );
});

test("after a rejection the demand letter stays marked draft", async () => {
  const { layer } = fakeEngine();
  await layer.decide({ claimId: "CLM-19550", actor: examiner, asOf: AS_OF });
  const reviewer = { id: "engine-reviewer", name: "Reviewer", role: "reviewer" as const, engineToken: "rae-token" };
  const rejected = await layer.signOff({
    claimId: "CLM-19550", actor: reviewer, action: "reject", decisionHash: "sha-1", rationale: "Need the lease.",
  });
  assert.equal(rejected.trust.latest?.signOffStatus, "rejected");
  assert.match(rejected.trust.caseFile?.demand?.paragraphs[0] ?? "", /^DRAFT\. Do not send/);
});

test("after sign-off the demand is dated today, not left as a draft", async () => {
  const { layer } = fakeEngine();
  await layer.decide({ claimId: "CLM-19550", actor: examiner, asOf: AS_OF });
  const reviewer = { id: "engine-reviewer", name: "Reviewer", role: "reviewer" as const, engineToken: "rae-token" };
  const signed = await layer.signOff({
    claimId: "CLM-19550", actor: reviewer, action: "approve", decisionHash: "sha-1", rationale: "Read the lease",
  });
  assert.doesNotMatch(signed.trust.caseFile?.demand?.paragraphs[0] ?? "", /^DRAFT/);
  assert.equal(signed.trust.caseFile?.decision, "release");
});
