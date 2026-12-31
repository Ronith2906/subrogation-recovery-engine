import assert from "node:assert/strict";
import { test } from "node:test";
import { claims } from "../lib/claims.ts";
import { DEMO_AS_OF } from "../lib/format.ts";
import { runSupervisor } from "./supervisor.ts";
import { SUPERVISOR_VERSION } from "./versions.ts";

const byId = Object.fromEntries(claims.map((claim) => [claim.id, claim]));

test("the supervisor passes a clear rear-end and versions every check", () => {
  const result = runSupervisor(byId["CLM-18442"], DEMO_AS_OF);
  assert.equal(result.version, SUPERVISOR_VERSION);
  assert.equal(result.passed, true);
  assert.equal(result.desk.decision, "release");
  assert.equal(result.checks.length, 5);
  assert.ok(result.checks.every((check) => check.pass && check.version === SUPERVISOR_VERSION));
});

test("the supervisor fails a file that is missing proof of payment", () => {
  const result = runSupervisor(
    {
      ...byId["CLM-18442"],
      evidence: byId["CLM-18442"].evidence.map((item) =>
        item.label === "Proof of payment" ? { ...item, present: false } : item,
      ),
    },
    DEMO_AS_OF,
  );
  assert.equal(result.passed, false);
  const check = result.checks.find((item) => item.id === "proof_of_payment");
  assert.equal(check?.pass, false);
  assert.match(check?.reason ?? "", /Proof of payment is missing/);
  assert.notEqual(result.desk.decision, "release");
});

test("the supervisor fails an unnamed adverse party, a bad date, and an expired deadline", () => {
  const unnamed = runSupervisor(
    { ...byId["CLM-19550"], adverseName: null },
    DEMO_AS_OF,
  );
  assert.equal(
    unnamed.checks.find((check) => check.id === "adverse_party_named")?.pass,
    false,
  );

  const impossible = runSupervisor(
    { ...byId["CLM-18442"], lossDate: "2023-11-31" },
    DEMO_AS_OF,
  );
  assert.equal(
    impossible.checks.find((check) => check.id === "loss_date_valid")?.pass,
    false,
  );

  const expired = runSupervisor(
    { ...byId["CLM-18442"], lossDate: "2023-11-01" },
    DEMO_AS_OF,
  );
  assert.equal(
    expired.checks.find((check) => check.id === "deadline_not_expired")?.pass,
    false,
  );
});

test("the supervisor fails when citation evidence behind a liability signal is missing", () => {
  const result = runSupervisor(
    {
      ...byId["CLM-18442"],
      evidence: byId["CLM-18442"].evidence.map((item) =>
        item.label === "Citation" ? { ...item, present: false } : item,
      ),
    },
    DEMO_AS_OF,
  );
  const check = result.checks.find(
    (item) => item.id === "liability_signal_evidence",
  );
  assert.equal(check?.pass, false);
  assert.match(check?.reason ?? "", /citation/);
});
