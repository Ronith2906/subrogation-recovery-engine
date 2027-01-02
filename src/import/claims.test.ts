import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClaimImport } from "./claims.ts";

const good = {
  id: "CLM-1001",
  insured: "Ada Cole",
  line: "Auto",
  lossDate: "2026-04-12",
  statuteYears: 3,
  paidIndemnity: 4200,
  paidAlae: 100,
  deductibleApplies: true,
  deductibleAmount: 500,
  notes: "The other driver ran a red light. City Mutual is on the file.",
  adverseName: "Sam Ortiz",
  adverseCarrier: "City Mutual",
  adversePolicy: "CM-1",
  citation: true,
  impactConsistent: true,
  insuredStatement: true,
  adverseAdmission: false,
  witness: true,
  wordVsWord: false,
  contractualIndemnity: false,
  evidence: [
    { label: "Proof of payment", present: true, note: "Paid.", quote: "Indemnity issued." },
    { label: "Citation", present: true, note: "Issued.", quote: "Citation issued." },
    { label: "Photos", present: true, note: "On file.", quote: "Photo log." },
    { label: "Insured statement", present: true, note: "On file.", quote: "I had the light." },
    { label: "Witness", present: true, note: "On file.", quote: "The light was red." },
  ],
};

test("a valid JSON book imports", () => {
  const result = parseClaimImport(
    "claims.json",
    JSON.stringify({ format: "recovery-desk.claims.v1", claims: [good] }),
  );
  assert.equal(result.issues.length, 0);
  assert.equal(result.claims[0]?.id, "CLM-1001");
  assert.equal(result.claims[0]?.signals.citation, true);
});

test("a CSV row with a bad date is refused with a clear error", () => {
  const header =
    "id,insured,line,lossDate,statuteYears,paidIndemnity,paidAlae,deductibleApplies,deductibleAmount,notes,citation,impactConsistent,insuredStatement,adverseAdmission,witness,wordVsWord,contractualIndemnity,evidence";
  const row = `CLM-1002,Ada Cole,Auto,not-a-date,3,4200,0,true,500,Notes,true,true,true,false,false,false,false,"[{""label"":""Proof of payment"",""present"":true,""note"":""Paid""}]"`;
  const result = parseClaimImport("claims.csv", `${header}\n${row}\n`);
  assert.equal(result.claims.length, 0);
  assert.ok(result.issues.some((issue) => issue.field === "lossDate"));
  assert.ok(result.issues.some((issue) => /YYYY-MM-DD/.test(issue.message)));
});

test("duplicate claim ids are refused", () => {
  const result = parseClaimImport("claims.json", JSON.stringify({ claims: [good, good] }));
  assert.equal(result.claims.length, 0);
  assert.ok(result.issues.some((issue) => /more than once/.test(issue.message)));
});
