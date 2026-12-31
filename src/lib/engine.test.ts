import assert from "node:assert/strict";
import { test } from "node:test";
import { claims } from "./claims.ts";
import {
  liabilityOf,
  orderCases,
  runCase,
  statuteDays,
  summarize,
} from "./engine.ts";

const byId = Object.fromEntries(claims.map((claim) => [claim.id, claim]));

test("the clear rear-end is released", () => {
  const file = runCase(byId["CLM-18442"]);
  assert.equal(file.decision, "release");
  assert.equal(file.liabilityScore, 0.96);
  assert.equal(file.quantum.net, 5063.34);
  assert.equal(file.urgent, false);
  assert.ok(file.demand);
});

test("the parking-lot file is held for the carrier, and the carrier clears it", () => {
  const held = runCase(byId["CLM-19007"]);
  assert.equal(held.decision, "hold");
  assert.equal(held.holdFact, "the adverse carrier");
  assert.equal(held.quantum.net, 510);
  assert.equal(held.clearedNet, 1146.4);
  assert.equal(held.demand?.paragraphs[0].startsWith("DRAFT"), true);

  const released = runCase({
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
  const file = runCase(byId["CLM-20115"]);
  assert.equal(file.decision, "release");
  assert.equal(statuteDays(byId["CLM-20115"]), 46);
  assert.equal(file.urgent, true);
  assert.equal(file.quantum.net, 7238.26);
});

test("the tenant fire is released on indemnity and a named carrier", () => {
  const file = runCase(byId["CLM-19550"]);
  assert.equal(file.decision, "release");
  assert.equal(file.liabilityScore, 0.82);
  assert.equal(file.quantum.net, 19938.96);
});

test("a first-party pipe burst and a hit-and-run both close", () => {
  const pipe = runCase(byId["CLM-17690"]);
  const ghost = runCase(byId["CLM-18821"]);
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
  const file = runCase({ ...byId["CLM-18442"], lossDate: "2023-11-01" });
  assert.ok(file.statuteDays < 0);
  assert.equal(file.decision, "close");
  assert.equal(file.expired, true);
});

test("the book totals the six sample files", () => {
  const files = orderCases(claims.map(runCase));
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
