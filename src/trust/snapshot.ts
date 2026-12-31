import type { CaseFile, Claim } from "../lib/types";
import { decimalString } from "./canonical";
import type { SourceQuote } from "./types";

export function sourceQuotesOf(claim: Claim): SourceQuote[] {
  return claim.evidence.map((item) => ({
    label: item.label,
    present: item.present,
    quote: item.quote ?? item.note,
  }));
}

export function evidenceSafeClaim(claim: Claim): Record<string, unknown> {
  return {
    id: claim.id,
    insured: claim.insured,
    line: claim.line,
    lossDate: claim.lossDate,
    statuteYears: claim.statuteYears,
    jurisdiction: claim.jurisdiction,
    paidIndemnity: claim.paidIndemnity,
    paidAlae: claim.paidAlae,
    deductibleApplies: claim.deductibleApplies,
    deductibleAmount: claim.deductibleAmount,
    scene: claim.scene,
    notes: claim.notes,
    account: claim.account,
    adverseName: claim.adverseName,
    adverseCarrier: claim.adverseCarrier,
    adversePolicy: claim.adversePolicy,
    signals: claim.signals,
    evidence: claim.evidence.map((item) => ({
      label: item.label,
      present: item.present,
      note: item.note,
      quote: item.quote ?? item.note,
    })),
  };
}

export function evidenceSafeDecision(file: CaseFile): Record<string, unknown> {
  return {
    decision: file.decision,
    liabilityScore: decimalString(file.liabilityScore),
    collectability: decimalString(file.collectability),
    net: decimalString(file.quantum.net),
    demandAmount: decimalString(file.quantum.demandAmount),
    statuteDays: Number.isFinite(file.statuteDays) ? file.statuteDays : null,
    filingReview: file.filingReview,
    urgent: file.urgent,
    holdFact: file.holdFact,
    asOf: file.asOf,
  };
}
