import {
  getAsOf,
  isIsoDateFormat,
  longDate,
  parseIsoDate,
  round2,
} from "./format";
import type {
  CaseFile,
  Claim,
  Decision,
  EvidenceItem,
  LossDateIssue,
  Quantum,
  Signals,
} from "./types";

export const RULE = {
  liabilityFloor: 0.8,
  collectabilityFloor: 0.8,
  netFloor: 750,
  urgencyDays: 60,
  demandWindowDays: 30,
  pursuitBase: 350,
  pursuitRate: 0.04,
  liabilityCap: 0.96,
  knownCarrier: 0.92,
  namedParty: 0.55,
  unknownParty: 0.08,
  identifiedBase: 0.4,
} as const;

const SIGNAL_EVIDENCE: { signal: keyof Signals; label: string; missing: string }[] =
  [
    { signal: "citation", label: "Citation", missing: "the citation" },
    { signal: "impactConsistent", label: "Photos", missing: "the photos" },
    {
      signal: "insuredStatement",
      label: "Insured statement",
      missing: "the insured statement",
    },
    { signal: "adverseAdmission", label: "Admission", missing: "the admission" },
    { signal: "witness", label: "Witness", missing: "the witness statement" },
    {
      signal: "contractualIndemnity",
      label: "Lease indemnity",
      missing: "the lease indemnity",
    },
  ];

function utcNoon(iso: string): number {
  const parsed = parseIsoDate(iso);
  if (!parsed) return Number.NaN;
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
}

function isoFromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function lossDateIssue(
  lossDate: string,
  asOf = getAsOf(),
): LossDateIssue | null {
  if (!isIsoDateFormat(lossDate)) return "invalid";
  const loss = parseIsoDate(lossDate);
  if (!loss) return "impossible";
  const clock = parseIsoDate(asOf);
  if (!clock) return "invalid";
  const lossMs = Date.UTC(loss.year, loss.month - 1, loss.day, 12);
  const asOfMs = Date.UTC(clock.year, clock.month - 1, clock.day, 12);
  if (lossMs > asOfMs) return "future";
  return null;
}

export function lossDateHoldReason(issue: LossDateIssue, lossDate: string): string {
  if (issue === "invalid") {
    return `The date of loss "${lossDate}" is not a valid YYYY-MM-DD date.`;
  }
  if (issue === "impossible") {
    return `The date of loss ${lossDate} is not a real calendar day.`;
  }
  return `The date of loss ${lossDate} is after the desk clock.`;
}

export function statuteDeadlineIso(claim: Claim): string | null {
  const loss = parseIsoDate(claim.lossDate);
  if (!loss) return null;
  const year = loss.year + claim.statuteYears;
  const day = Math.min(loss.day, daysInMonth(year, loss.month));
  return isoFromUtc(Date.UTC(year, loss.month - 1, day, 12));
}

export function statuteDays(claim: Claim, asOf = getAsOf()): number {
  if (lossDateIssue(claim.lossDate, asOf)) return Number.NaN;
  const deadline = statuteDeadlineIso(claim);
  if (!deadline) return Number.NaN;
  return Math.round((utcNoon(deadline) - utcNoon(asOf)) / 86_400_000);
}

export function liabilityOf(claim: Claim): { score: number; reasons: string[] } {
  if (!claim.adverseName) {
    const reasons = [
      "No adverse party is named on the file. Liability stays at 0.08 until someone is named.",
    ];
    if (claim.signals.contractualIndemnity) {
      reasons.push(
        "A written indemnity is on the file, but it does not identify who must pay. The desk does not treat the adverse party as identified.",
      );
    }
    return { score: RULE.unknownParty, reasons };
  }

  let score = RULE.identifiedBase;
  const reasons = [
    "An adverse party is identified, so the desk starts at 0.40.",
  ];

  const add = (on: boolean, delta: number, text: string) => {
    if (!on) return;
    score += delta;
    reasons.push(text);
  };

  add(claim.signals.citation, 0.22, "A citation names the other driver. +0.22.");
  add(
    claim.signals.impactConsistent,
    0.1,
    "The physical damage matches the account. +0.10.",
  );
  add(
    claim.signals.insuredStatement,
    0.06,
    "The insured's statement is on the file. +0.06.",
  );
  add(
    claim.signals.adverseAdmission,
    0.14,
    "The adverse party admitted the contact. +0.14.",
  );
  add(
    claim.signals.witness,
    0.1,
    "An independent witness supports the account. +0.10.",
  );
  add(
    claim.signals.contractualIndemnity,
    0.12,
    "A written indemnity shifts this loss. +0.12.",
  );

  if (claim.signals.wordVsWord) {
    score -= 0.16;
    reasons.push(
      "The two accounts contradict each other, and nothing breaks the tie. −0.16.",
    );
  }

  return {
    score: Math.min(RULE.liabilityCap, Math.max(0.04, round2(score))),
    reasons,
  };
}

export function collectabilityOf(claim: Claim): { rate: number; reason: string } {
  if (!claim.adverseName) {
    if (claim.adverseCarrier) {
      return {
        rate: RULE.unknownParty,
        reason: `${claim.adverseCarrier} is listed, but no adverse party is named. Collectability is 0.08.`,
      };
    }
    return {
      rate: RULE.unknownParty,
      reason: "No one is named to collect from. Collectability is 0.08.",
    };
  }
  if (claim.adverseCarrier) {
    return {
      rate: RULE.knownCarrier,
      reason: `${claim.adverseCarrier} is on the file. A named carrier collects at 0.92.`,
    };
  }
  return {
    rate: RULE.namedParty,
    reason: `${claim.adverseName} is named, and the carrier is not. Collectability stays at 0.55.`,
  };
}

export function quantumOf(
  claim: Claim,
  liability: number,
  collectability: number,
): Quantum {
  const gross = round2(claim.paidIndemnity);
  const pursuit = round2(RULE.pursuitBase + gross * RULE.pursuitRate);
  const expected = round2(gross * liability * collectability);
  const deductibleApplies = Boolean(claim.deductibleApplies);
  const deductible = deductibleApplies ? round2(claim.deductibleAmount) : 0;
  return {
    gross,
    pursuit,
    expected,
    net: round2(expected - pursuit),
    deductibleApplies,
    deductible,
    demandAmount: round2(gross + deductible),
    insuredReimbursement: deductible,
  };
}

function evidenceOf(claim: Claim): EvidenceItem[] {
  return claim.evidence.map((item) => {
    if (item.label === "Adverse carrier" && claim.adverseCarrier) {
      return { ...item, present: true, note: claim.adverseCarrier };
    }
    return item;
  });
}

function evidencePresent(items: EvidenceItem[], label: string): boolean {
  return items.some((item) => item.label === label && item.present);
}

export function missingSupport(claim: Claim): string[] {
  const items = evidenceOf(claim);
  const missing: string[] = [];
  if (!evidencePresent(items, "Proof of payment")) {
    missing.push("proof of payment");
  }
  for (const rule of SIGNAL_EVIDENCE) {
    if (claim.signals[rule.signal] && !evidencePresent(items, rule.label)) {
      missing.push(rule.missing);
    }
  }
  return missing;
}

function failuresOf(
  claim: Claim,
  liability: number,
  collectability: number,
  net: number,
  days: number,
  dateIssue: LossDateIssue | null,
  missing: string[],
): string[] {
  const failures: string[] = [];
  if (dateIssue) {
    failures.push(lossDateHoldReason(dateIssue, claim.lossDate));
  } else if (days < 0) {
    failures.push("The statute on this desk model has already run.");
  }
  if (!claim.adverseName) {
    failures.push("No adverse party is named. The desk will not release this file.");
  }
  if (liability < RULE.liabilityFloor) {
    failures.push(
      `Liability is ${liability.toFixed(2)}, under the 0.80 floor.`,
    );
  }
  if (collectability < RULE.collectabilityFloor) {
    failures.push(
      `Collectability is ${collectability.toFixed(2)}, under the 0.80 floor.`,
    );
  }
  if (net < RULE.netFloor) {
    failures.push(
      `Net recovery is under the $${RULE.netFloor} pursuit floor.`,
    );
  }
  if (missing.length > 0) {
    failures.push(
      `The file is missing ${missing.join(", ")}. The desk will not release without that support.`,
    );
  }
  return failures;
}

function clears(liability: number, collectability: number, net: number, days: number) {
  return (
    Number.isFinite(days) &&
    days >= 0 &&
    liability >= RULE.liabilityFloor &&
    collectability >= RULE.collectabilityFloor &&
    net >= RULE.netFloor
  );
}

function withCarrier(claim: Claim): Claim {
  return {
    ...claim,
    adverseCarrier: claim.adverseCarrier ?? "Recorded carrier",
  };
}

function demandFor(
  claim: Claim,
  quantum: Quantum,
  decision: Decision,
  holdFact: string | null,
  deadline: string | null,
  filingReview: boolean,
): CaseFile["demand"] {
  if (decision === "close") return null;

  const carrier = claim.adverseCarrier ?? "Adverse carrier — not on file";
  const party = claim.adverseName ?? "Adverse party — not named";
  const policy = claim.adversePolicy ?? "not on file";
  const stamp =
    decision === "hold"
      ? `DRAFT. Do not send. This letter is waiting on: ${holdFact}.`
      : "Draft for an examiner to send. Nothing in this letter has been mailed.";

  const deductibleLine = quantum.deductibleApplies
    ? `Demo rule: the insured's deductible of ${usd(quantum.deductible)} applies. The demand includes that deductible, and ${usd(quantum.insuredReimbursement)} of any recovery is owed back to the insured. These figures are desk rules, not legal advice.`
    : "Demo rule: no deductible applies on this file. The demand is the paid indemnity only. These figures are desk rules, not legal advice.";

  const paymentLine =
    filingReview && deadline
      ? `Fewer than ${RULE.demandWindowDays} days remain before the lawsuit deadline of ${longDate(deadline)}. We demand payment of ${usd(quantum.demandAmount)} by ${longDate(deadline)}. This file is flagged for immediate filing or a tolling review. Direct the response to the examiner on ${claim.id}.`
      : `We demand payment of ${usd(quantum.demandAmount)} within ${RULE.demandWindowDays} days. Direct the response to the examiner on ${claim.id}.`;

  return {
    title: `${claim.id} — demand`,
    paragraphs: [
      stamp,
      `${carrier}\nRe: ${party}`,
      `Our insured: ${claim.insured}\nDate of loss: ${longDate(claim.lossDate)}\nOur claim: ${claim.id}\nYour policy: ${policy}`,
      `We paid ${usd(quantum.gross)} in indemnity on this loss. Paid loss-adjustment expense is on the file and is not part of this demand.`,
      deductibleLine,
      claim.account,
      paymentLine,
      "Prepared by the recovery desk. An examiner sends it, or it does not go.",
    ],
  };
}

function usd(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(n);
}

function auditFor(
  claim: Claim,
  liability: number,
  collectability: number,
  quantum: Quantum,
  days: number,
  decision: Decision,
  holdFact: string | null,
  asOf: string,
  filingReview: boolean,
): CaseFile["audit"] {
  const gate =
    decision === "release"
      ? "Gate released the draft. An examiner may send it."
      : decision === "hold"
        ? `Gate held the file. Missing fact: ${holdFact}.`
        : "Gate closed the file. No demand will be drafted for sending.";

  const clock = Number.isFinite(days)
    ? `${days} days on the desk clock as of ${asOf}.`
    : `Desk clock as of ${asOf} cannot run on this date of loss.`;

  const events: CaseFile["audit"] = [
    {
      time: "09:14:02",
      text: `Intake read ${claim.id}. Indemnity ${usd(quantum.gross)}. ${clock}`,
    },
    {
      time: "09:14:03",
      text: `Liability scored ${liability.toFixed(2)} on ${claim.adverseName ?? "no named party"}.`,
    },
    {
      time: "09:14:04",
      text: `Collectability ${collectability.toFixed(2)}. Expected ${usd(quantum.expected)} against a pursuit cost of ${usd(quantum.pursuit)}.`,
    },
    {
      time: "09:14:05",
      text: `Net recovery ${usd(quantum.net)}. The pursuit floor is ${usd(RULE.netFloor)}. Demand amount ${usd(quantum.demandAmount)}${quantum.deductibleApplies ? `, including a ${usd(quantum.deductible)} deductible owed back to the insured` : ""}.`,
    },
  ];

  if (filingReview) {
    events.push({
      time: "09:14:06",
      text: "Fewer than 30 days remain before the lawsuit deadline. Flagged for immediate filing or a tolling review.",
    });
    events.push({ time: "09:14:07", text: gate });
  } else {
    events.push({ time: "09:14:06", text: gate });
  }

  return events;
}

function joinFacts(facts: string[]): string {
  if (facts.length === 1) return facts[0];
  if (facts.length === 2) return `${facts[0]} and ${facts[1]}`;
  return `${facts.slice(0, -1).join(", ")}, and ${facts[facts.length - 1]}`;
}

export function runCase(claim: Claim, asOf = getAsOf()): CaseFile {
  const dateIssue = lossDateIssue(claim.lossDate, asOf);
  const liability = liabilityOf(claim);
  const collected = collectabilityOf(claim);
  const quantum = quantumOf(claim, liability.score, collected.rate);
  const days = statuteDays(claim, asOf);
  const deadline = dateIssue ? null : statuteDeadlineIso(claim);
  const expired = Number.isFinite(days) && days < 0;
  const missing = missingSupport(claim);
  const named = Boolean(claim.adverseName);
  const scoredClear = clears(
    liability.score,
    collected.rate,
    quantum.net,
    days,
  );
  const supportClear = missing.length === 0 && named && !dateIssue;
  const passed = scoredClear && supportClear;

  let decision: Decision = passed ? "release" : "close";
  let holdFact: string | null = null;
  let clearedNet: number | null = null;

  if (dateIssue) {
    decision = "hold";
    holdFact = lossDateHoldReason(dateIssue, claim.lossDate);
  } else if (!passed && scoredClear && missing.length > 0 && named) {
    decision = "hold";
    holdFact = joinFacts(missing);
  } else if (
    !passed &&
    named &&
    !claim.adverseCarrier &&
    !expired &&
    Number.isFinite(days)
  ) {
    const nextClaim = withCarrier(claim);
    const nextLiability = liabilityOf(nextClaim);
    const nextCollected = collectabilityOf(nextClaim);
    const nextQuantum = quantumOf(
      nextClaim,
      nextLiability.score,
      nextCollected.rate,
    );
    const nextMissing = missingSupport(nextClaim);
    if (
      clears(nextLiability.score, nextCollected.rate, nextQuantum.net, days)
    ) {
      decision = "hold";
      clearedNet = nextQuantum.net;
      holdFact =
        nextMissing.length > 0
          ? joinFacts(["the adverse carrier", ...nextMissing])
          : "the adverse carrier";
    }
  } else if (!passed && scoredClear && !named) {
    decision = "close";
  }

  const failures = passed
    ? []
    : failuresOf(
        claim,
        liability.score,
        collected.rate,
        quantum.net,
        days,
        dateIssue,
        missing,
      );

  const filingReview =
    decision !== "close" &&
    Number.isFinite(days) &&
    days >= 0 &&
    days < RULE.demandWindowDays;
  const urgent = decision === "release" && Number.isFinite(days) && days <= RULE.urgencyDays;

  const headline =
    decision === "release"
      ? filingReview
        ? "Release. File or toll now."
        : urgent
          ? "Release. Mail it this week."
          : "Release. An examiner may send."
      : decision === "hold"
        ? dateIssue
          ? "Hold. The date of loss cannot be used."
          : "Hold. One fact moves this file."
        : "Close. Do not pursue.";

  const rationale =
    decision === "release"
      ? filingReview
        ? "The file clears the desk rule, and fewer than 30 days remain before the lawsuit deadline. File or seek a tolling review now. The demand uses that real deadline. It has not been sent."
        : urgent
          ? "The file clears the desk rule, and the clock is inside 60 days. The demand is ready. It has not been sent."
          : "The file clears the desk rule. Liability, collectability, net recovery, a named adverse party, and the supporting evidence are all over the line. The demand is ready. It has not been sent."
      : decision === "hold"
        ? dateIssue
          ? `${holdFact} The desk holds the file until the date of loss is a real past or present calendar day.`
          : `Do not send. The desk is waiting on ${holdFact}. The draft is for the examiner to read, not to mail.`
        : "Do not pursue. A demand on this file would overstate what the desk can support.";

  return {
    claim,
    asOf,
    liabilityScore: liability.score,
    liabilityReasons: liability.reasons,
    collectability: collected.rate,
    collectabilityReason: collected.reason,
    quantum,
    statuteDays: days,
    statuteDeadline: deadline,
    lossDateIssue: dateIssue,
    urgent,
    filingReview,
    expired,
    evidence: evidenceOf(claim),
    decision,
    headline,
    rationale,
    failures,
    holdFact,
    clearedNet,
    demand: demandFor(
      claim,
      quantum,
      decision,
      holdFact,
      deadline,
      filingReview,
    ),
    audit: auditFor(
      claim,
      liability.score,
      collected.rate,
      quantum,
      days,
      decision,
      holdFact,
      asOf,
      filingReview,
    ),
  };
}

const rank: Record<Decision, number> = { release: 0, hold: 1, close: 2 };

export function orderCases(files: CaseFile[]): CaseFile[] {
  return [...files].sort((a, b) => {
    const byDecision = rank[a.decision] - rank[b.decision];
    if (byDecision !== 0) return byDecision;
    return b.quantum.net - a.quantum.net;
  });
}

export function summarize(files: CaseFile[]) {
  const paid = round2(
    files.reduce((sum, file) => sum + file.claim.paidIndemnity, 0),
  );
  const ready = files.filter((file) => file.decision === "release");
  const held = files.filter((file) => file.decision === "hold");
  const closed = files.filter((file) => file.decision === "close");
  return {
    paid,
    readyNet: round2(ready.reduce((sum, file) => sum + file.quantum.net, 0)),
    readyCount: ready.length,
    holdCount: held.length,
    clearedNet: round2(
      held.reduce((sum, file) => sum + (file.clearedNet ?? 0), 0),
    ),
    closedCount: closed.length,
    closedPaid: round2(
      closed.reduce((sum, file) => sum + file.claim.paidIndemnity, 0),
    ),
  };
}
