import type { CaseFile, Decision, FactOverlay } from "../lib/types";
import type { ChainReport, EvidenceRecord } from "./store";
import type { SupervisorCheck } from "./supervisor";

export type TrustRole = "examiner" | "reviewer" | "admin";

export interface TrustActor {
  id: string;
  name: string;
  role: TrustRole;
  /** Engine or desk title used to rank authority when several people sign. */
  deskRole?: string;
  /** Organization this actor belongs to. Absent in the public demo. */
  orgId?: string;
  /** A reviewer's own compliance engine token, passed through and never stored. */
  engineToken?: string;
}

/** What the compliance engine recorded for the latest assessment of a claim. */
export interface EngineReading {
  documentId: string;
  status: string;
  model: string | null;
  promptVersion: string | null;
  error: string | null;
  assignedTo: string[];
  evidenceValid: boolean;
  reproduced: boolean;
  reviews: { role: string; status: string; decidedBy: string | null; decision: string | null }[];
}

export type SignOffStatus =
  | "not_required"
  | "pending"
  | "approved"
  | "rejected";

export interface SourceQuote {
  label: string;
  present: boolean;
  quote: string;
}

export interface TrustDecisionView {
  claimId: string;
  decision: Decision;
  decisionHash: string;
  seq: number;
  ruleVersion: string;
  supervisorVersion: string;
  supervisorPassed: boolean;
  checks: SupervisorCheck[];
  sourceQuotes: SourceQuote[];
  requiresSignOff: boolean;
  signOffReasons: string[];
  signOffStatus: SignOffStatus;
  builtBy: TrustActor;
  signedBy: TrustActor | null;
  signedAt: string | null;
  rationale: string | null;
  /** Every person who signed this decision, in the order they signed. */
  signers: TrustActor[];
  final: boolean;
  createdAt: string;
  /** Present when the compliance engine is the trust layer. */
  ai?: EngineReading;
}

export interface ClaimTrustView {
  claimId: string;
  asOf: string;
  caseFile: CaseFile | null;
  latest: TrustDecisionView | null;
  records: EvidenceRecord[];
  chain: ChainReport;
  mode?: "local" | "engine";
}

export interface DecideRequest {
  claimId: string;
  overlay?: FactOverlay;
  actor: TrustActor;
  asOf: string;
}

export interface DecideResponse {
  caseFile: CaseFile;
  trust: ClaimTrustView;
}

export interface SignOffRequest {
  claimId: string;
  actor: TrustActor;
  action: "approve" | "reject";
  decisionHash: string;
  rationale: string;
}

export interface SignOffResponse {
  trust: ClaimTrustView;
}

export interface QueueItem {
  claimId: string;
  decision: Decision;
  decisionHash: string;
  signOffReasons: string[];
  builtBy: TrustActor;
  createdAt: string;
}

export class TrustRefusal extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "TrustRefusal";
    this.status = status;
  }
}

/** Typed boundary the domain and UI call. Swap LocalTrustLayer for an HTTP client later. */
export interface TrustLayer {
  decide(request: DecideRequest): Promise<DecideResponse>;
  getClaimTrust(claimId: string, asOf: string): Promise<ClaimTrustView>;
  signOff(request: SignOffRequest): Promise<SignOffResponse>;
  verifyChain(token?: string): Promise<ChainReport>;
  listQueue(token?: string): Promise<QueueItem[]>;
}
