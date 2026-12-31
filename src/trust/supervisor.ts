import {
  lossDateHoldReason,
  lossDateIssue,
  missingSupport,
  runCase,
  statuteDays,
} from "../lib/engine";
import type { CaseFile, Claim } from "../lib/types";
import { SUPERVISOR_RULES, SUPERVISOR_VERSION } from "./versions";

export interface SupervisorCheck {
  id: string;
  version: string;
  pass: boolean;
  reason: string;
}

export interface SupervisorResult {
  version: string;
  passed: boolean;
  checks: SupervisorCheck[];
  desk: CaseFile;
}

function proofOfPaymentPresent(claim: Claim): boolean {
  return claim.evidence.some(
    (item) => item.label === "Proof of payment" && item.present,
  );
}

export function runSupervisor(claim: Claim, asOf: string): SupervisorResult {
  const desk = runCase(claim, asOf);
  const missing = missingSupport(claim);
  const signalMissing = missing.filter((item) => item !== "proof of payment");
  const dateIssue = lossDateIssue(claim.lossDate, asOf);
  const days = statuteDays(claim, asOf);

  const checks: SupervisorCheck[] = [
    {
      id: SUPERVISOR_RULES.proofOfPayment.id,
      version: SUPERVISOR_RULES.proofOfPayment.version,
      pass: proofOfPaymentPresent(claim),
      reason: proofOfPaymentPresent(claim)
        ? "Proof of payment is on the file."
        : "Proof of payment is missing.",
    },
    {
      id: SUPERVISOR_RULES.signalEvidence.id,
      version: SUPERVISOR_RULES.signalEvidence.version,
      pass: signalMissing.length === 0,
      reason:
        signalMissing.length === 0
          ? "The evidence behind each scored liability signal is on the file."
          : `Missing liability-signal evidence: ${signalMissing.join(", ")}.`,
    },
    {
      id: SUPERVISOR_RULES.adverseParty.id,
      version: SUPERVISOR_RULES.adverseParty.version,
      pass: Boolean(claim.adverseName),
      reason: claim.adverseName
        ? `${claim.adverseName} is named as the adverse party.`
        : "No adverse party is named.",
    },
    {
      id: SUPERVISOR_RULES.lossDate.id,
      version: SUPERVISOR_RULES.lossDate.version,
      pass: dateIssue === null,
      reason:
        dateIssue === null
          ? `The date of loss ${claim.lossDate} is a real calendar day on or before the desk clock.`
          : lossDateHoldReason(dateIssue, claim.lossDate),
    },
    {
      id: SUPERVISOR_RULES.deadline.id,
      version: SUPERVISOR_RULES.deadline.version,
      pass: dateIssue === null && Number.isFinite(days) && days >= 0,
      reason:
        dateIssue !== null
          ? "The deadline cannot be checked until the date of loss is valid."
          : !Number.isFinite(days)
            ? "The deadline could not be computed."
            : days < 0
              ? "The statute on this desk model has already run."
              : `${days} days remain on the desk clock.`,
    },
  ];

  return {
    version: SUPERVISOR_VERSION,
    passed: checks.every((check) => check.pass),
    checks,
    desk,
  };
}

export function releaseBlockedBySupervisor(
  desk: CaseFile,
  supervisor: SupervisorResult,
): boolean {
  return desk.decision === "release" && !supervisor.passed;
}
