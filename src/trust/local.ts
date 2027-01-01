import { getClaim } from "../lib/claims";
import { runCase } from "../lib/engine";
import type { Claim, FactOverlay } from "../lib/types";
import { requireRole } from "./auth";
import { EvidenceStore, getEvidenceStore, type EvidenceRecord } from "./store";
import { evidenceSafeClaim, evidenceSafeDecision, sourceQuotesOf } from "./snapshot";
import { signOffReasons } from "./policy";
import { releaseBlockedBySupervisor, runSupervisor } from "./supervisor";
import {
  TrustRefusal,
  type ClaimTrustView,
  type DecideRequest,
  type DecideResponse,
  type QueueItem,
  type SignOffRequest,
  type SignOffResponse,
  type SignOffStatus,
  type TrustActor,
  type TrustDecisionView,
  type TrustLayer,
} from "./types";
import { DESK_RULE_VERSION, SUPERVISOR_VERSION } from "./versions";
import { EngineTrustLayer, engineConfigured } from "./engine";

function applyOverlay(claim: Claim, overlay?: FactOverlay): Claim {
  if (!overlay) return claim;
  return {
    ...claim,
    adverseCarrier: overlay.adverseCarrier ?? claim.adverseCarrier,
    adversePolicy: overlay.adversePolicy ?? claim.adversePolicy,
  };
}

function asActor(value: unknown): TrustActor | null {
  if (!value || typeof value !== "object") return null;
  const actor = value as TrustActor;
  if (!actor.id || !actor.name || !actor.role) return null;
  return actor;
}

function latestDecision(records: EvidenceRecord[]): EvidenceRecord | null {
  for (let i = records.length - 1; i >= 0; i -= 1) {
    if (records[i].eventType === "desk_decided") return records[i];
  }
  return null;
}

function signOffFor(
  records: EvidenceRecord[],
  decisionHash: string,
): EvidenceRecord | null {
  for (let i = records.length - 1; i >= 0; i -= 1) {
    const record = records[i];
    if (
      record.eventType === "human_signoff" &&
      record.payload.decisionHash === decisionHash
    ) {
      return record;
    }
  }
  return null;
}

function viewFromRecords(
  claimId: string,
  asOf: string,
  records: EvidenceRecord[],
  chain: ClaimTrustView["chain"],
  caseFile: ClaimTrustView["caseFile"],
): ClaimTrustView {
  const decision = latestDecision(records);
  if (!decision) {
    return { claimId, asOf, caseFile, latest: null, records, chain, mode: "local" };
  }

  const payload = decision.payload;
  const builtBy = asActor(payload.builtBy);
  if (!builtBy) {
    throw new TrustRefusal(500, "decision record is missing the actor who built it");
  }
  const signed = signOffFor(records, decision.entryHash);
  const requiresSignOff = payload.requiresSignOff === true;
  let signOffStatus: SignOffStatus = requiresSignOff ? "pending" : "not_required";
  let signedBy: TrustActor | null = null;
  let signedAt: string | null = null;
  let rationale: string | null = null;
  if (signed) {
    signOffStatus = signed.payload.action === "approve" ? "approved" : "rejected";
    signedBy = asActor(signed.payload.signedBy);
    signedAt = signed.createdAt;
    rationale =
      typeof signed.payload.rationale === "string" ? signed.payload.rationale : null;
  }

  const latest: TrustDecisionView = {
    claimId,
    decision: payload.decision as TrustDecisionView["decision"],
    decisionHash: decision.entryHash,
    seq: decision.seq,
    ruleVersion: String(payload.ruleVersion ?? DESK_RULE_VERSION),
    supervisorVersion: String(payload.supervisorVersion ?? SUPERVISOR_VERSION),
    supervisorPassed: payload.supervisorPassed === true,
    checks: Array.isArray(payload.checks)
      ? (payload.checks as TrustDecisionView["checks"])
      : [],
    sourceQuotes: Array.isArray(payload.sourceQuotes)
      ? (payload.sourceQuotes as TrustDecisionView["sourceQuotes"])
      : [],
    requiresSignOff,
    signOffReasons: Array.isArray(payload.signOffReasons)
      ? (payload.signOffReasons as string[])
      : [],
    signOffStatus,
    builtBy,
    signedBy,
    signedAt,
    rationale,
    final:
      signOffStatus === "not_required" ||
      signOffStatus === "approved" ||
      signOffStatus === "rejected",
    createdAt: decision.createdAt,
  };

  return { claimId, asOf, caseFile, latest, records, chain, mode: "local" };
}

export class LocalTrustLayer implements TrustLayer {
  constructor(private readonly store: EvidenceStore = getEvidenceStore()) {}

  async decide(request: DecideRequest): Promise<DecideResponse> {
    requireRole(request.actor, "examiner");
    const base = getClaim(request.claimId);
    if (!base) throw new TrustRefusal(404, "That claim is not on this book.");

    const claim = applyOverlay(base, request.overlay);
    const supervisor = runSupervisor(claim, request.asOf);
    let desk = supervisor.desk;
    if (releaseBlockedBySupervisor(desk, supervisor)) {
      desk = {
        ...desk,
        decision: "hold",
        headline: "Hold. The supervisor blocked release.",
        rationale:
          "Do not send. A deterministic supervisor check failed after the desk scored the file.",
        holdFact: supervisor.checks
          .filter((check) => !check.pass)
          .map((check) => check.reason)
          .join(" "),
      };
    }

    const reasons = signOffReasons(desk);
    const requiresSignOff = reasons.length > 0;
    if (requiresSignOff && desk.demand) {
      desk = {
        ...desk,
        demand: {
          ...desk.demand,
          paragraphs: [
            "DRAFT. Do not send. This release is waiting on examiner sign-off.",
            ...desk.demand.paragraphs.slice(1),
          ],
        },
      };
    }

    await this.store.append(
      "desk_decided",
      {
        claimId: claim.id,
        ruleVersion: DESK_RULE_VERSION,
        supervisorVersion: SUPERVISOR_VERSION,
        builtBy: request.actor,
        source: evidenceSafeClaim(claim),
        sourceQuotes: sourceQuotesOf(claim),
        checks: supervisor.checks,
        supervisorPassed: supervisor.passed,
        desk: evidenceSafeDecision(desk),
        decision: desk.decision,
        requiresSignOff,
        signOffReasons: reasons,
        asOf: request.asOf,
      },
      claim.id,
    );

    const trust = await this.getClaimTrust(claim.id, request.asOf);
    return { caseFile: desk, trust: { ...trust, caseFile: desk } };
  }

  async getClaimTrust(claimId: string, asOf: string): Promise<ClaimTrustView> {
    const base = getClaim(claimId);
    if (!base) throw new TrustRefusal(404, "That claim is not on this book.");
    const records = await this.store.entriesFor(claimId);
    const chain = await this.store.inspect();
    const decision = latestDecision(records);
    let caseFile = null;
    if (decision) {
      const source = decision.payload.source as Claim | undefined;
      caseFile = source ? runCase(source, asOf) : runCase(base, asOf);
      const pending =
        decision.payload.requiresSignOff === true &&
        !signOffFor(records, decision.entryHash);
      if (pending && caseFile.demand) {
        caseFile = {
          ...caseFile,
          demand: {
            ...caseFile.demand,
            paragraphs: [
              "DRAFT. Do not send. This release is waiting on examiner sign-off.",
              ...caseFile.demand.paragraphs.slice(1),
            ],
          },
        };
      }
    }
    return viewFromRecords(claimId, asOf, records, chain, caseFile);
  }

  async signOff(request: SignOffRequest): Promise<SignOffResponse> {
    requireRole(request.actor, "reviewer");
    const rationale = request.rationale.trim();
    if (!rationale) {
      throw new TrustRefusal(422, "A rationale is required.");
    }
    const records = await this.store.entriesFor(request.claimId);
    const decision = latestDecision(records);
    if (!decision) {
      throw new TrustRefusal(404, "No decision is on record for this claim.");
    }
    if (decision.entryHash !== request.decisionHash) {
      throw new TrustRefusal(
        409,
        "decision hash does not match; the file was rebuilt after this review opened",
      );
    }
    if (decision.payload.requiresSignOff !== true) {
      throw new TrustRefusal(422, "This decision does not need examiner sign-off.");
    }
    if (signOffFor(records, decision.entryHash)) {
      throw new TrustRefusal(409, "This decision is already signed off.");
    }
    const builtBy = asActor(decision.payload.builtBy);
    if (builtBy && builtBy.id === request.actor.id) {
      throw new TrustRefusal(
        403,
        "The actor who built or released this case cannot approve it.",
      );
    }

    await this.store.append(
      "human_signoff",
      {
        claimId: request.claimId,
        decisionHash: request.decisionHash,
        decisionSeq: decision.seq,
        action: request.action,
        rationale,
        signedBy: request.actor,
      },
      request.claimId,
    );

    return { trust: await this.getClaimTrust(request.claimId, String(decision.payload.asOf ?? "")) };
  }

  verifyChain() {
    return this.store.inspect();
  }

  async listQueue(): Promise<QueueItem[]> {
    const records = await this.store.readAll();
    const byClaim = new Map<string, EvidenceRecord[]>();
    for (const record of records) {
      if (!record.claimId) continue;
      const list = byClaim.get(record.claimId) ?? [];
      list.push(record);
      byClaim.set(record.claimId, list);
    }
    const items: QueueItem[] = [];
    for (const [claimId, claimRecords] of byClaim) {
      const decision = latestDecision(claimRecords);
      if (!decision || decision.payload.requiresSignOff !== true) continue;
      if (signOffFor(claimRecords, decision.entryHash)) continue;
      const builtBy = asActor(decision.payload.builtBy);
      if (!builtBy) continue;
      items.push({
        claimId,
        decision: decision.payload.decision as QueueItem["decision"],
        decisionHash: decision.entryHash,
        signOffReasons: Array.isArray(decision.payload.signOffReasons)
          ? (decision.payload.signOffReasons as string[])
          : [],
        builtBy,
        createdAt: decision.createdAt,
      });
    }
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}

let layer: LocalTrustLayer | null = null;
let engineLayer: EngineTrustLayer | null = null;

export function getTrustLayer(): TrustLayer {
  if (engineConfigured()) {
    engineLayer ??= new EngineTrustLayer();
    return engineLayer;
  }
  if (!layer || process.env.RECOVERY_DESK_EVIDENCE_PATH) {
    layer = new LocalTrustLayer(getEvidenceStore());
  }
  return layer;
}

export function resetTrustLayerForTests(): void {
  layer = null;
  engineLayer = null;
}
