import assert from "node:assert/strict";
import { test } from "node:test";
import { claims, claimsForClock } from "./claims.ts";
import {
  liabilityOf,
  orderCases,
  runCase,
  statuteDays,
  statuteDeadlineIso,
  summarize,
} from "./engine.ts";
import { DEMO_AS_OF, getAsOf, todayUtcIso } from "./format.ts";

const byId = Object.fromEntries(claims.map((claim) => [claim.id, claim]));

function run(claim: (typeof claims)[number], asOf = DEMO_AS_OF) {
  return runCase(claim, asOf);
}

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void,
): void {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(vars)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("the clear rear-end is released", () => {
  const file = run(byId["CLM-18442"]);
  assert.equal(file.decision, "release");
  assert.equal(file.liabilityScore, 0.96);
  assert.equal(file.quantum.net, 5063.34);
  assert.equal(file.urgent, false);
  assert.ok(file.demand);
});

test("the parking-lot file is held for the carrier, and the carrier clears it", () => {
  const held = run(byId["CLM-19007"]);
  assert.equal(held.decision, "hold");
  assert.equal(held.holdFact, "the adverse carrier");
  assert.equal(held.quantum.net, 510);
  assert.equal(held.clearedNet, 1146.4);
  assert.equal(held.demand?.paragraphs[0].startsWith("DRAFT"), true);

  const released = run({
    ...byId["CLM-19007"],
    adverseCarrier: "Northline Indemnity",
    adversePolicy: "NI-77301",
  });
  assert.equal(released.decision, "release");
  assert.equal(released.quantum.net, 1146.4);
  assert.equal(
    released.evidence.find((item) => item.label === "Adverse carrier")?.present,
    true,
  );
  assert.equal(
    released.demand?.paragraphs.some((paragraph) =>
      paragraph.includes("would not name"),
    ),
    false,
  );
  assert.equal(
    released.demand?.paragraphs.some((paragraph) =>
      paragraph.includes("September 18, 2026"),
    ),
    true,
  );
});

test("the left-turn file is released and inside the mail-this-week window", () => {
  const file = run(byId["CLM-20115"]);
  assert.equal(file.decision, "release");
  assert.equal(statuteDays(byId["CLM-20115"], DEMO_AS_OF), 46);
  assert.equal(file.urgent, true);
  assert.equal(file.quantum.net, 7238.26);
});

test("the tenant fire is released on indemnity and a named carrier", () => {
  const file = run(byId["CLM-19550"]);
  assert.equal(file.decision, "release");
  assert.equal(file.liabilityScore, 0.82);
  assert.equal(file.quantum.net, 19938.96);
});

test("a first-party pipe burst and a hit-and-run both close", () => {
  const pipe = run(byId["CLM-17690"]);
  const ghost = run(byId["CLM-18821"]);
  assert.equal(pipe.decision, "close");
  assert.equal(ghost.decision, "close");
  assert.equal(pipe.demand, null);
  assert.equal(ghost.demand, null);
  assert.ok(pipe.quantum.net < 0);
  assert.ok(ghost.quantum.net < 0);
});

test("a contradictory account is marked down", () => {
  const scored = liabilityOf({
    ...byId["CLM-19007"],
    signals: { ...byId["CLM-19007"].signals, wordVsWord: true },
  });
  assert.equal(scored.score, 0.64);
});

test("a strong file whose statute has run is closed", () => {
  const file = run({ ...byId["CLM-18442"], lossDate: "2023-11-01" });
  assert.ok(file.statuteDays < 0);
  assert.equal(file.decision, "close");
  assert.equal(file.expired, true);
});

test("the book totals the six sample files", () => {
  const files = orderCases(claims.map((claim) => run(claim)));
  const book = summarize(files);
  assert.equal(book.paid, 61530);
  assert.equal(book.readyCount, 3);
  assert.equal(book.readyNet, 32240.56);
  assert.equal(book.holdCount, 1);
  assert.equal(book.clearedNet, 1146.4);
  assert.equal(book.closedCount, 2);
  assert.equal(book.closedPaid, 14700);
  assert.deepEqual(
    files.map((file) => file.claim.id),
    ["CLM-19550", "CLM-20115", "CLM-18442", "CLM-19007", "CLM-18821", "CLM-17690"],
  );
});

test("missing proof of payment holds a file that would otherwise release", () => {
  const file = run({
    ...byId["CLM-18442"],
    evidence: byId["CLM-18442"].evidence.map((item) =>
      item.label === "Proof of payment" ? { ...item, present: false } : item,
    ),
  });
  assert.equal(file.decision, "hold");
  assert.equal(file.liabilityScore, 0.96);
  assert.match(file.holdFact ?? "", /proof of payment/);
  assert.ok(file.failures.some((failure) => failure.includes("proof of payment")));
  assert.equal(file.demand?.paragraphs[0].startsWith("DRAFT"), true);
});

test("missing evidence behind a liability signal holds the file", () => {
  const file = run({
    ...byId["CLM-18442"],
    evidence: byId["CLM-18442"].evidence.map((item) =>
      item.label === "Citation" ? { ...item, present: false } : item,
    ),
  });
  assert.equal(file.decision, "hold");
  assert.match(file.holdFact ?? "", /citation/);
});

test("a file with every evidence item marked missing does not release", () => {
  const file = run({
    ...byId["CLM-18442"],
    evidence: byId["CLM-18442"].evidence.map((item) => ({
      ...item,
      present: false,
    })),
  });
  assert.equal(file.decision, "hold");
  assert.notEqual(file.decision, "release");
  assert.ok(file.holdFact);
});

test("the sample book keeps the same story on any desk clock", () => {
  for (const asOf of [DEMO_AS_OF, "2026-12-31", "2027-01-02", "2028-06-15", todayUtcIso()]) {
    const files = claimsForClock(asOf).map((claim) => runCase(claim, asOf));
    const book = summarize(files);
    assert.equal(book.readyCount, 3, asOf);
    assert.equal(book.holdCount, 1, asOf);
    assert.equal(book.closedCount, 2, asOf);
    const leftTurn = files.find((file) => file.claim.id === "CLM-20115");
    assert.equal(leftTurn?.decision, "release", asOf);
    assert.equal(statuteDays(leftTurn!.claim, asOf), 46, asOf);
    const held = files.find((file) => file.claim.id === "CLM-19007");
    assert.equal(held?.decision, "hold", asOf);
    assert.equal(held?.holdFact, "the adverse carrier", asOf);
  }
});

test("deadlines default to today and the demo date is opt-in", () => {
  withEnv(
    {
      RECOVERY_DESK_AS_OF: undefined,
      NEXT_PUBLIC_RECOVERY_DESK_AS_OF: undefined,
      RECOVERY_DESK_DEMO_CLOCK: undefined,
      NEXT_PUBLIC_RECOVERY_DESK_DEMO_CLOCK: undefined,
    },
    () => {
      const today = todayUtcIso();
      assert.equal(getAsOf(), today);
      const live = claimsForClock(today).find((claim) => claim.id === "CLM-20115")!;
      assert.equal(statuteDays(live), statuteDays(live, today));
      assert.equal(statuteDays(live, today), 46);
      assert.equal(runCase(live).asOf, today);
      assert.equal(runCase(live).decision, "release");
    },
  );

  withEnv({ RECOVERY_DESK_DEMO_CLOCK: "1" }, () => {
    assert.equal(getAsOf(), DEMO_AS_OF);
    const demo = claimsForClock().find((claim) => claim.id === "CLM-20115")!;
    assert.equal(statuteDays(demo), 46);
  });

  withEnv({ RECOVERY_DESK_AS_OF: "2026-12-31" }, () => {
    assert.equal(getAsOf(), "2026-12-31");
    const pinned = claimsForClock().find((claim) => claim.id === "CLM-20115")!;
    assert.equal(statuteDays(pinned), 46);
    assert.equal(runCase(pinned).decision, "release");
  });
});

test("an unparseable loss date is held with a stated reason", () => {
  const file = run({ ...byId["CLM-18442"], lossDate: "not-a-date" });
  assert.equal(file.decision, "hold");
  assert.equal(file.lossDateIssue, "invalid");
  assert.ok(file.failures.some((failure) => failure.includes("not a valid")));
  assert.ok(file.holdFact);
});

test("an impossible loss date is held instead of rolling over", () => {
  const file = run({ ...byId["CLM-18442"], lossDate: "2023-11-31" });
  assert.equal(file.decision, "hold");
  assert.equal(file.lossDateIssue, "impossible");
  assert.ok(
    file.failures.some((failure) => failure.includes("not a real calendar day")),
  );
  assert.equal(file.demand?.paragraphs[0].startsWith("DRAFT"), true);
});

test("a future loss date is held with a stated reason", () => {
  const file = run({ ...byId["CLM-18442"], lossDate: "2027-01-01" });
  assert.equal(file.decision, "hold");
  assert.equal(file.lossDateIssue, "future");
  assert.ok(file.failures.some((failure) => failure.includes("after the desk clock")));
});

test("a February 29 loss-date deadline clamps to February 28 in a non-leap year", () => {
  const claim = {
    ...byId["CLM-18442"],
    lossDate: "2024-02-29",
    statuteYears: 3,
  };
  assert.equal(statuteDeadlineIso(claim), "2027-02-28");
  assert.equal(statuteDays(claim, DEMO_AS_OF), 103);

  const leap = { ...claim, statuteYears: 4 };
  assert.equal(statuteDeadlineIso(leap), "2028-02-29");
});

test("a claim with no adverse party name is not released to Unknown party", () => {
  const file = run({
    ...byId["CLM-19550"],
    adverseName: null,
  });
  assert.notEqual(file.decision, "release");
  assert.equal(file.liabilityScore, 0.08);
  assert.equal(
    file.liabilityReasons.some((reason) =>
      reason.includes("An adverse party is identified"),
    ),
    false,
  );
  assert.ok(
    file.liabilityReasons.some((reason) =>
      reason.includes("does not identify who must pay"),
    ),
  );
  assert.equal(file.demand, null);
  assert.equal(
    file.demand?.paragraphs.some((paragraph) =>
      paragraph.includes("Unknown party"),
    ) ?? false,
    false,
  );
});

test("when fewer than 30 days remain, the demand uses the real lawsuit deadline", () => {
  const file = run(byId["CLM-20115"], "2026-12-31");
  assert.equal(file.statuteDays, 2);
  assert.equal(file.decision, "release");
  assert.equal(file.filingReview, true);
  assert.equal(file.statuteDeadline, "2027-01-02");
  const letter = file.demand?.paragraphs.join("\n") ?? "";
  assert.equal(letter.includes("within 30 days"), false);
  assert.equal(letter.includes("January 2, 2027"), true);
  assert.match(letter, /immediate filing or a tolling review/);
});

test("when 30 or more days remain, the demand keeps the 30-day window", () => {
  const file = run(byId["CLM-20115"]);
  assert.equal(file.statuteDays, 46);
  assert.equal(file.filingReview, false);
  const letter = file.demand?.paragraphs.join("\n") ?? "";
  assert.equal(letter.includes("within 30 days"), true);
});

test("the demand packet itemizes a deductible and the insured reimbursement", () => {
  const file = run(byId["CLM-18442"]);
  assert.equal(file.quantum.deductibleApplies, true);
  assert.equal(file.quantum.deductible, 500);
  assert.equal(file.quantum.demandAmount, 6920);
  assert.equal(file.quantum.insuredReimbursement, 500);
  const letter = file.demand?.paragraphs.join("\n") ?? "";
  assert.match(letter, /deductible of \$500\.00 applies/);
  assert.match(letter, /owed back to the insured/);
  assert.match(letter, /\$6,920\.00/);
  assert.match(letter, /not legal advice/);
});

test("a file with no deductible says so in the demand packet", () => {
  const file = run({
    ...byId["CLM-18442"],
    deductibleApplies: false,
    deductibleAmount: 0,
  });
  assert.equal(file.quantum.deductibleApplies, false);
  assert.equal(file.quantum.demandAmount, 6420);
  const letter = file.demand?.paragraphs.join("\n") ?? "";
  assert.match(letter, /no deductible applies/);
});
