export type Line = "Auto" | "Property" | "Commercial";

export type Decision = "release" | "hold" | "close";

export interface EvidenceItem {
  label: string;
  present: boolean;
  note: string;
}

export interface Signals {
  citation: boolean;
  impactConsistent: boolean;
  insuredStatement: boolean;
  adverseAdmission: boolean;
  witness: boolean;
  wordVsWord: boolean;
  contractualIndemnity: boolean;
}

export interface Claim {
  id: string;
  insured: string;
  line: Line;
  lossDate: string;
  statuteYears: number;
  jurisdiction: string;
  paidIndemnity: number;
  paidAlae: number;
  scene: string;
  notes: string;
  account: string;
  adverseName: string | null;
  adverseCarrier: string | null;
  adversePolicy: string | null;
  signals: Signals;
  evidence: EvidenceItem[];
}

export interface FactOverlay {
  adverseCarrier?: string;
  adversePolicy?: string;
}

export interface Quantum {
  gross: number;
  pursuit: number;
  expected: number;
  net: number;
}

export interface CaseFile {
  claim: Claim;
  liabilityScore: number;
  liabilityReasons: string[];
  collectability: number;
  collectabilityReason: string;
  quantum: Quantum;
  statuteDays: number;
  urgent: boolean;
  expired: boolean;
  evidence: EvidenceItem[];
  decision: Decision;
  headline: string;
  rationale: string;
  failures: string[];
  holdFact: string | null;
  clearedNet: number | null;
  demand: { title: string; paragraphs: string[] } | null;
  audit: { time: string; text: string }[];
}
