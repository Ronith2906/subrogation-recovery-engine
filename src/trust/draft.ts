import type { CaseFile } from "../lib/types";
import type { SignOffStatus } from "./types";

/** A demand stays a draft until the release is finally approved, or never needed a signature. */
export function letterMustStayDraft(
  requiresSignOff: boolean,
  status: SignOffStatus,
): boolean {
  if (!requiresSignOff) return false;
  return status !== "approved";
}

export function draftStamp(status: SignOffStatus, engine: boolean): string {
  if (status === "rejected") {
    return "DRAFT. Do not send. The reviewer rejected this release.";
  }
  if (engine) {
    return "DRAFT. Do not send. This release is waiting on reviewer sign-off in the compliance engine.";
  }
  return "DRAFT. Do not send. This release is waiting on examiner sign-off.";
}

export function withDraftWarning(
  caseFile: CaseFile,
  status: SignOffStatus,
  engine = false,
): CaseFile {
  if (!caseFile.demand) return caseFile;
  const stamp = draftStamp(status, engine);
  const rest = caseFile.demand.paragraphs[0]?.startsWith("DRAFT.")
    ? caseFile.demand.paragraphs.slice(1)
    : caseFile.demand.paragraphs;
  return {
    ...caseFile,
    demand: {
      ...caseFile.demand,
      paragraphs: [stamp, ...rest],
    },
  };
}
