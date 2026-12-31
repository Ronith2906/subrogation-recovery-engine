import { AS_OF, longDate, round2 } from "./format";
import type { CaseFile, Claim, Decision, EvidenceItem, Quantum } from "./types";

export const RULE = {
  liabilityFloor: 0.8,
  collectabilityFloor: 0.8,
  netFloor: 750,
  urgencyDays: 60,
  pursuitBase: 350,
  pursuitRate: 0.04,
  liabilityCap: 0.96,
  knownCarrier: 0.92,
  namedParty: 0.55,
  unknownParty: 0.08,
  identifiedBase: 0.4,
} as const;

function utcNoon(iso: string): number {
  return Date.parse(`${iso}T12:00:00Z`);
}

export function statuteDays(claim: Claim, asOf = AS_OF): number {
  const deadline = new Date(utcNoon(claim.lossDate));
  deadline.setUTCFullYear(deadline.getUTCFullYear() + claim.statuteYears);
  return Math.round((deadline.getTime() - utcNoon(asOf)) / 86_400_000);
}

export function liabilityOf(claim: Claim): { score: number; reasons: string[] } {
  if (!claim.adverseName && !claim.signals.contractualIndemnity) {
    return {
      score: RULE.unknownParty,
      reasons: [
        "No adverse party is on the file. Liability stays at 0.08 until someone is named.",
      ],
    };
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
  if (claim.adverseCarrier) {
    return {
      rate: RULE.knownCarrier,
      reason: `${claim.adverseCarrier} is on the file. A named carrier collects at 0.92.`,
    };
  }
  if (claim.adverseName) {
    return {
      rate: RULE.namedParty,
      reason: `${claim.adverseName} is named, and the carrier is not. Collectability stays at 0.55.`,
    };
  }
  return {
    rate: RULE.unknownParty,
    reason: "No one is named to collect from. Collectability is 0.08.",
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
  return {
    gross,
    pursuit,
    expected,
    net: round2(expected - pursuit),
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

function failuresOf(
  liability: number,
  collectability: number,
  net: number,
  days: number,
): string[] {
  const failures: string[] = [];
  if (days < 0) {
    failures.push("The statute on this desk model has already run.");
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
  return failures;
}

function clears(liability: number, collectability: number, net: number, days: number) {
  return (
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
): CaseFile["demand"] {
  if (decision === "close") return null;

  const carrier = claim.adverseCarrier ?? "Adverse carrier — not on file";
  const party = claim.adverseName ?? "Unknown party";
  const policy = claim.adversePolicy ?? "not on file";
  const stamp =
    decision === "hold"
      ? `DRAFT. Do not send. This letter is waiting on one fact: ${holdFact}.`
      : "Draft for an examiner to send. Nothing in this letter has been mailed.";

  return {
    title: `${claim.id} — demand`,
    paragraphs: [
      stamp,
      `${carrier}\nRe: ${party}`,
      `Our insured: ${claim.insured}\nDate of loss: ${longDate(claim.lossDate)}\nOur claim: ${claim.id}\nYour policy: ${policy}`,
      `We paid ${usd(quantum.gross)} in indemnity on this loss. Paid loss-adjustment expense is on the file and is not part of this demand.`,
      claim.account,
      `We demand payment of ${usd(quantum.gross)} within 30 days. Direct the response to the examiner on ${claim.id}.`,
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
): CaseFile["audit"] {
  const gate =
    decision === "release"
      ? "Gate released the draft. An examiner may send it."
      : decision === "hold"
        ? `Gate held the file. Missing fact: ${holdFact}.`
        : "Gate closed the file. No demand will be drafted for sending.";

  return [
    {
      time: "09:14:02",
      text: `Intake read ${claim.id}. Indemnity ${usd(quantum.gross)}. ${days} days on the desk clock.`,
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
      text: `Net recovery ${usd(quantum.net)}. The pursuit floor is ${usd(RULE.netFloor)}.`,
    },
    { time: "09:14:06", text: gate },
  ];
}

export function runCase(claim: Claim): CaseFile {
  const liability = liabilityOf(claim);
  const collected = collectabilityOf(claim);
  const quantum = quantumOf(claim, liability.score, collected.rate);
  const days = statuteDays(claim);
  const expired = days < 0;
  const passed = clears(liability.score, collected.rate, quantum.net, days);

  let decision: Decision = passed ? "release" : "close";
  let holdFact: string | null = null;
  let clearedNet: number | null = null;

  if (!passed && claim.adverseName && !claim.adverseCarrier && !expired) {
    const nextClaim = withCarrier(claim);
    const nextLiability = liabilityOf(nextClaim);
    const nextCollected = collectabilityOf(nextClaim);
    const nextQuantum = quantumOf(
      nextClaim,
      nextLiability.score,
      nextCollected.rate,
    );
    if (
      clears(nextLiability.score, nextCollected.rate, nextQuantum.net, days)
    ) {
      decision = "hold";
      holdFact = "the adverse carrier";
      clearedNet = nextQuantum.net;
    }
  }

  const failures = passed
    ? []
    : failuresOf(liability.score, collected.rate, quantum.net, days);

  const urgent = decision === "release" && days <= RULE.urgencyDays;

  const headline =
    decision === "release"
      ? urgent
        ? "Release. Mail it this week."
        : "Release. An examiner may send."
      : decision === "hold"
        ? "Hold. One fact moves this file."
        : "Close. Do not pursue.";

  const rationale =
    decision === "release"
      ? urgent
        ? "The file clears the desk rule, and the clock is inside 60 days. The demand is ready. It has not been sent."
        : "The file clears the desk rule. Liability, collectability, and net recovery are all over the line. The demand is ready. It has not been sent."
      : decision === "hold"
        ? "Do not send. The carrier is the one missing fact, and putting it on the file clears the rule. The draft is for the examiner to read, not to mail."
        : "Do not pursue. A demand on this file would overstate what the desk can support.";

  return {
    claim,
    liabilityScore: liability.score,
    liabilityReasons: liability.reasons,
    collectability: collected.rate,
    collectabilityReason: collected.reason,
    quantum,
    statuteDays: days,
    urgent,
    expired,
    evidence: evidenceOf(claim),
    decision,
    headline,
    rationale,
    failures,
    holdFact,
    clearedNet,
    demand: demandFor(claim, quantum, decision, holdFact),
    audit: auditFor(
      claim,
      liability.score,
      collected.rate,
      quantum,
      days,
      decision,
      holdFact,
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
