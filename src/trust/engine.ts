/**
 * Trust layer backed by ai-compliance-engine.
 *
 * The desk still does the domain work: it scores the file and proposes release, hold
 * or close. The compliance engine is the one trust layer: its AI model reads the claim
 * notes and cites each liability signal, a deterministic supervisor applies the
 * subrogation playbook, every step goes into its hash-chained evidence log, and named
 * reviewers sign off through its /decisions endpoint.
 *
 * Turn it on with COMPLIANCE_ENGINE_URL and COMPLIANCE_ENGINE_TOKEN (the desk's own
 * system user in the engine, with upload and audit). Without them the desk uses the
 * local trust layer.
 */
import { getClaim } from "../lib/claims";
import { runCase } from "../lib/engine";
import { getAsOf } from "../lib/format";
import type { CaseFile, Claim, FactOverlay, Signals } from "../lib/types";
import { requireRole } from "./auth";
import { letterMustStayDraft, withDraftWarning } from "./draft";
import { creditedSignOff, type RecordedSignOff } from "./signers";
import type { ChainReport, EvidenceRecord } from "./store";
import { releaseBlockedBySupervisor, runSupervisor, type SupervisorCheck } from "./supervisor";
import type { TrustActor } from "./types";
import {
  TrustRefusal,
  type ClaimTrustView,
  type DecideRequest,
  type DecideResponse,
  type EngineReading,
  type QueueItem,
  type SignOffRequest,
  type SignOffResponse,
  type SignOffStatus,
  type SourceQuote,
  type TrustDecisionView,
  type TrustLayer,
} from "./types";

type Json = Record<string, unknown>;

const SIGNAL_NAMES: Record<keyof Signals, string> = {
  citation: "citation",
  impactConsistent: "impact_consistent",
  insuredStatement: "insured_statement",
  adverseAdmission: "adverse_admission",
  witness: "witness",
  wordVsWord: "word_vs_word",
  contractualIndemnity: "contractual_indemnity",
};

export function engineConfigured(): boolean {
  return Boolean(process.env.COMPLIANCE_ENGINE_URL && process.env.COMPLIANCE_ENGINE_TOKEN);
}

function words(snake: string): string {
  return snake.replaceAll("_", " ");
}

function obj(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(obj) : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function applyOverlay(claim: Claim, overlay?: FactOverlay): Claim {
  if (!overlay) return claim;
  return {
    ...claim,
    adverseCarrier: overlay.adverseCarrier ?? claim.adverseCarrier,
    adversePolicy: overlay.adversePolicy ?? claim.adversePolicy,
  };
}

/** The notes the AI reads: the claim file's own words, plus any fact the desk recorded. */
export function notesFor(claim: Claim): string {
  const parts = [claim.notes];
  if (claim.adverseCarrier && !claim.notes.includes(claim.adverseCarrier)) {
    parts.push(
      `Recorded on the desk: the adverse carrier is ${claim.adverseCarrier}` +
        (claim.adversePolicy ? `, policy ${claim.adversePolicy}.` : "."),
    );
  }
  for (const item of claim.evidence) {
    if (item.present && item.quote) parts.push(`${item.label}: ${item.quote}`);
  }
  return parts.join("\n\n");
}

/** What the desk proposes, in the engine's terms. Floats are fine: the engine reads them as decimals. */
export function proposalFor(claim: Claim, desk: CaseFile) {
  const signals: Record<string, boolean> = {};
  for (const [key, name] of Object.entries(SIGNAL_NAMES)) {
    if (claim.signals[key as keyof Signals]) signals[name] = true;
  }
  return {
    decision: desk.decision,
    liability_score: Number(desk.liabilityScore.toFixed(4)),
    collectability: Number(desk.collectability.toFixed(4)),
    net_recovery: Number(desk.quantum.net.toFixed(2)),
    days_to_deadline: Number.isFinite(desk.statuteDays) ? Math.trunc(desk.statuteDays) : null,
    adverse_party_named: Boolean(claim.adverseName),
    proof_of_payment: claim.evidence.some((e) => e.label === "Proof of payment" && e.present),
    signals,
  };
}

function signOffStatusOf(status: string | null): SignOffStatus {
  if (status === "passed") return "not_required";
  if (status === "accepted" || status === "accepted_unverified") return "approved";
  if (status === "rejected") return "rejected";
  return "pending";
}

function checksOf(decision: Json): SupervisorCheck[] {
  const checks: SupervisorCheck[] = list(decision.rules).map((rule) => {
    const fired = rule.outcome === "governing" || rule.outcome === "outranked";
    const values = Object.entries(obj(rule.values))
      .map(([k, v]) => `${words(k)} = ${v === null ? "unknown" : String(v)}`)
      .join(", ");
    return {
      id: String(rule.rule_id),
      version: `v${String(rule.version)}`,
      pass: !fired && rule.outcome !== "not_evaluable",
      reason: `${String(rule.condition)} → ${String(rule.outcome).replaceAll("_", " ")}${values ? ` (${values})` : ""}. Approved by ${String(rule.approver)}.`,
    };
  });
  for (const gap of list(decision.not_checked)) {
    checks.push({
      id: "could-not-check",
      version: "engine",
      pass: false,
      reason: `${String(gap.item)}: ${String(gap.reason)}`,
    });
  }
  return checks;
}

function quotesOf(intake: Json, worker: Json): SourceQuote[] {
  const quotes: SourceQuote[] = [];
  for (const [name, cited] of Object.entries(obj(intake.signals))) {
    quotes.push({ label: `AI cited: ${words(name)}`, present: true, quote: String(obj(cited).quote ?? "") });
  }
  const party = obj(intake.adverse_party);
  if (party.name) {
    quotes.push({ label: `AI cited the adverse party: ${String(party.name)}`, present: true, quote: String(party.quote) });
  }
  const payment = obj(intake.payment_proof);
  if (payment.quote) {
    quotes.push({ label: "AI cited proof of payment", present: true, quote: String(payment.quote) });
  }
  for (const finding of list(worker.findings)) {
    const detail = obj(finding.detail);
    if (detail.result === "unsupported") {
      quotes.push({
        label: `Desk scored ${String(finding.item).replace(/^signal /, "").replaceAll("_", " ")}, but the AI found no quote for it`,
        present: false,
        quote: "No supporting sentence in the claim notes.",
      });
    }
  }
  for (const rejected of list(intake.rejected)) {
    quotes.push({
      label: `Rejected AI citation: ${String(rejected.item)}`,
      present: false,
      quote: String(rejected.reason),
    });
  }
  return quotes;
}

function notChecked(): ChainReport {
  return { valid: false, entriesChecked: 0, genesisHash: null, headSeq: null, headHash: null, firstBadSeq: null, problem: "nothing assessed yet" };
}

function chainOf(report: Json): ChainReport {
  return {
    valid: report.valid === true,
    entriesChecked: Number(report.entries_checked ?? 0),
    genesisHash: text(report.genesis_hash),
    headSeq: typeof report.head_seq === "number" ? report.head_seq : null,
    headHash: text(report.head_hash),
    firstBadSeq: typeof report.first_bad_seq === "number" ? report.first_bad_seq : null,
    problem: text(report.problem),
  };
}

/** Build the desk's view of a claim from the engine's replay of its latest assessment. */
export function viewFromReplay(
  claimId: string,
  asOf: string,
  replay: Json,
  chain: ChainReport,
  caseFile: CaseFile | null,
): ClaimTrustView {
  const timeline = list(replay.timeline);
  const records: EvidenceRecord[] = timeline.map((entry) => ({
    seq: Number(entry.seq),
    eventType: String(entry.event_type),
    claimId,
    payload: obj(entry.payload),
    prevHash: String(entry.prev_hash),
    entryHash: String(entry.entry_hash),
    hashVersion: 1,
    createdAt: String(entry.created_at),
  }));
  const event = (type: string) => records.filter((r) => r.eventType === type).at(-1) ?? null;
  const received = event("document_received");
  const decided = event("supervisor_decided");
  if (!received || !decided) {
    return { claimId, asOf, caseFile, latest: null, records, chain, mode: "engine" };
  }
  const intake = event("intake_completed")?.payload ?? {};
  const worker = event("worker_completed")?.payload ?? {};
  const decision = obj(decided.payload.decision);
  const proposal = obj(received.payload.source_values);
  const status = text(replay.document_status);
  const signOffStatus = signOffStatusOf(status);
  const humans = list(replay.human_decisions);
  const recorded: RecordedSignOff[] = humans
    .filter((h) => h.status === "decided")
    .map((h, index) => {
      const name = String(h.decided_by ?? h.assigned_to ?? "Reviewer");
      const deskRole = String(h.assigned_to ?? "reviewer");
      const actor: TrustActor = {
        id: name,
        name,
        role: "reviewer",
        deskRole,
      };
      return {
        actor,
        action: h.decision === "rejected" ? "reject" : "approve",
        rationale: text(h.rationale),
        signedAt: text(h.decided_at) ?? "",
        seq: index,
      };
    });
  const credited = creditedSignOff(recorded);
  const reasons = humans.flatMap((h) =>
    list(h.reasons).map((r) => `${String(h.assigned_to)}: ${String(r.item ?? r.rule_id ?? r.category)}${r.reason ? ` (${String(r.reason)})` : ""}.`),
  );
  const actor = obj(received.payload.actor);
  const engineVersion = text(obj(replay.engine_version).original) ?? "unknown";
  const ai: EngineReading = {
    documentId: String(replay.document_id),
    status: status ?? "unknown",
    model: text(intake.model),
    promptVersion: text(intake.prompt_version),
    error: text(intake.error),
    assignedTo: (decision.assigned_to as string[] | undefined) ?? [],
    evidenceValid: replay.evidence_valid === true,
    reproduced: replay.supervisor_decision_reproduced === true,
    reviews: humans.map((h) => ({
      role: String(h.assigned_to),
      status: String(h.status),
      decidedBy: text(h.decided_by),
      decision: text(h.decision),
    })),
  };
  const latest: TrustDecisionView = {
    claimId,
    decision: (proposal.decision as TrustDecisionView["decision"]) ?? "hold",
    decisionHash: String(received.payload.sha256),
    seq: decided.seq,
    ruleVersion: list(decision.rules).map((r) => `${String(r.rule_id)} v${String(r.version)}`).join(", ") || "no rules",
    supervisorVersion: `ai-compliance-engine ${engineVersion}`,
    supervisorPassed: decision.status === "passed",
    checks: checksOf(decision),
    sourceQuotes: quotesOf(intake, worker),
    requiresSignOff: decision.status !== "passed",
    signOffReasons: reasons,
    signOffStatus,
    builtBy: { id: String(actor.user_id ?? "desk"), name: String(actor.name ?? "Recovery Desk"), role: "examiner" },
    signedBy: credited?.actor ?? null,
    signedAt: credited?.signedAt || null,
    rationale: credited?.rationale ?? null,
    signers: recorded.map((item) => item.actor),
    final: signOffStatus !== "pending",
    createdAt: decided.createdAt,
    ai,
  };
  return { claimId, asOf, caseFile, latest, records, chain, mode: "engine" };
}

function draftOnly(caseFile: CaseFile, status: "pending" | "rejected" = "pending"): CaseFile {
  return withDraftWarning(caseFile, status, true);
}

export class EngineTrustLayer implements TrustLayer {
  // Facts recorded on the desk (a carrier, a policy) for this server's lifetime.
  private readonly overlays = new Map<string, FactOverlay>();

  constructor(
    private readonly baseUrl: string = process.env.COMPLIANCE_ENGINE_URL ?? "",
    private readonly token: string = process.env.COMPLIANCE_ENGINE_TOKEN ?? "",
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  private async call(path: string, init: RequestInit = {}, token = this.token): Promise<Json> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl.replace(/\/$/, "")}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
        cache: "no-store",
      });
    } catch {
      throw new TrustRefusal(502, "The compliance engine could not be reached.");
    }
    const body = obj(await response.json().catch(() => ({})));
    if (!response.ok) {
      const detail = body.detail ?? body.error ?? body.message;
      const message = typeof detail === "string" ? detail : JSON.stringify(detail ?? `HTTP ${response.status}`);
      throw new TrustRefusal(response.status === 404 ? 404 : response.status >= 500 ? 502 : response.status, `Compliance engine: ${message}`);
    }
    return body;
  }

  private caseFileFor(
    claimId: string,
    asOf: string,
    status: "not_required" | "pending" | "approved" | "rejected",
    requiresSignOff: boolean,
  ): CaseFile | null {
    const base = getClaim(claimId, asOf);
    if (!base) return null;
    const caseFile = runCase(applyOverlay(base, this.overlays.get(claimId)), asOf);
    return letterMustStayDraft(requiresSignOff, status)
      ? draftOnly(caseFile, status === "rejected" ? "rejected" : "pending")
      : caseFile;
  }

  async decide(request: DecideRequest): Promise<DecideResponse> {
    requireRole(request.actor, "examiner");
    const base = getClaim(request.claimId, request.asOf);
    if (!base) throw new TrustRefusal(404, "That claim is not on this book.");
    if (request.overlay) this.overlays.set(base.id, { ...this.overlays.get(base.id), ...request.overlay });
    const claim = applyOverlay(base, this.overlays.get(base.id));
    const supervisor = runSupervisor(claim, request.asOf);
    let desk = supervisor.desk;
    if (releaseBlockedBySupervisor(desk, supervisor)) {
      desk = { ...desk, decision: "hold", headline: "Hold. The desk's own release gate blocked release." };
    }
    await this.call("/claims/assess", {
      method: "POST",
      body: JSON.stringify({ claim_id: claim.id, notes: notesFor(claim), desk: proposalFor(claim, desk) }),
    });
    const trust = await this.getClaimTrust(claim.id, request.asOf);
    const status = trust.latest?.signOffStatus ?? "pending";
    const requires = trust.latest?.requiresSignOff === true || status === "pending";
    const caseFile = letterMustStayDraft(requires, status)
      ? draftOnly(desk, status === "rejected" ? "rejected" : "pending")
      : desk;
    return { caseFile, trust: { ...trust, caseFile } };
  }

  async getClaimTrust(claimId: string, asOf: string): Promise<ClaimTrustView> {
    if (!getClaim(claimId, asOf)) throw new TrustRefusal(404, "That claim is not on this book.");
    let latest: Json;
    try {
      latest = await this.call(`/claims/${encodeURIComponent(claimId)}/latest`);
    } catch (error) {
      if (error instanceof TrustRefusal && error.status === 404) {
        return { claimId, asOf, caseFile: null, latest: null, records: [], chain: notChecked(), mode: "engine" };
      }
      throw error;
    }
    const replay = await this.call(`/replay/${String(latest.document_id)}`);
    // The desk's system user may only upload, so it checks this claim's own entries
    // through the replay; a full-chain check is for an auditor's or reviewer's token.
    const records = list(replay.timeline);
    const chain: ChainReport = {
      valid: replay.evidence_valid === true,
      entriesChecked: records.length,
      genesisHash: null,
      headSeq: records.length ? Number(records.at(-1)?.seq) : null,
      headHash: records.length ? String(records.at(-1)?.entry_hash) : null,
      firstBadSeq: null,
      problem: replay.evidence_valid === true ? null : "the engine's replay found a broken or edited entry",
    };
    const status = signOffStatusOf(text(replay.document_status));
    const requiresSignOff = status !== "not_required";
    return viewFromReplay(
      claimId,
      asOf,
      replay,
      chain,
      this.caseFileFor(claimId, asOf, status, requiresSignOff),
    );
  }

  async signOff(request: SignOffRequest): Promise<SignOffResponse> {
    requireRole(request.actor, "reviewer");
    const reviewerToken = request.actor.engineToken;
    if (!reviewerToken) {
      throw new TrustRefusal(401, "Sign in with your own compliance engine token to sign off.");
    }
    const rationale = request.rationale.trim();
    if (!rationale) throw new TrustRefusal(422, "A rationale is required.");
    const asOf = getAsOf();
    const trust = await this.getClaimTrust(request.claimId, asOf);
    if (!trust.latest?.ai) throw new TrustRefusal(404, "No assessment is on record for this claim.");
    if (trust.latest.decisionHash !== request.decisionHash) {
      throw new TrustRefusal(409, "decision hash does not match; the file was reassessed after this review opened");
    }
    // Every open review this reviewer may decide on this assessment.
    const queue = await this.call("/decisions?status=pending&limit=200", {}, reviewerToken);
    const mine = list(queue.items).filter((item) => String(item.document_id) === trust.latest?.ai?.documentId);
    if (mine.length === 0) {
      throw new TrustRefusal(403, "Nothing on this claim is waiting on your roles.");
    }
    for (const item of mine) {
      const unverified = list(item.reasons).some((r) => r.category === "could_not_verify");
      await this.call(
        `/decisions/${String(item.decision_id)}`,
        {
          method: "POST",
          body: JSON.stringify({
            decision: request.action === "approve" ? "accepted" : "rejected",
            rationale,
            document_sha256: request.decisionHash,
            ...(unverified && request.action === "approve" ? { manual_check: rationale } : {}),
          }),
        },
        reviewerToken,
      );
    }
    return { trust: await this.getClaimTrust(request.claimId, asOf) };
  }

  async verifyChain(token?: string): Promise<ChainReport> {
    return chainOf(await this.call("/verify-chain", {}, token ?? this.token));
  }

  async listQueue(token?: string): Promise<QueueItem[]> {
    if (!token) return [];
    const queue = await this.call("/decisions?status=pending&limit=200", {}, token);
    return list(queue.items)
      .filter((item) => String(item.filename ?? "").startsWith("claim:"))
      .map((item) => ({
        claimId: String(item.filename).slice("claim:".length),
        decision: "release",
        decisionHash: String(item.document_sha256 ?? ""),
        signOffReasons: list(item.reasons).map((r) => String(r.item ?? r.rule_id ?? r.category)),
        builtBy: { id: "desk", name: "Recovery Desk", role: "examiner" },
        createdAt: String(item.received_at ?? ""),
      }));
  }
}
