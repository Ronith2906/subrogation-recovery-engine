import type { Claim, EvidenceItem, Line, Signals } from "../lib/types";
import { isIsoDateFormat, parseIsoDate } from "../lib/format";

export const IMPORT_FORMAT = "recovery-desk.claims.v1";

export interface ImportIssue {
  row: number | null;
  claimId: string | null;
  field: string | null;
  message: string;
}

export interface ImportResult {
  claims: Claim[];
  issues: ImportIssue[];
}

const LINES: Line[] = ["Auto", "Property", "Commercial"];
const SIGNAL_KEYS: (keyof Signals)[] = [
  "citation",
  "impactConsistent",
  "insuredStatement",
  "adverseAdmission",
  "witness",
  "wordVsWord",
  "contractualIndemnity",
];

function issue(
  message: string,
  row: number | null,
  claimId: string | null,
  field: string | null,
): ImportIssue {
  return { row, claimId, field, message };
}

function asBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1 ? true : value === 0 ? false : null;
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (["true", "yes", "1", "y"].includes(text)) return true;
  if (["false", "no", "0", "n", ""].includes(text)) return false;
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function parseEvidence(value: unknown, row: number | null, claimId: string | null, issues: ImportIssue[]): EvidenceItem[] {
  let raw = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value) as unknown;
    } catch {
      issues.push(issue("Evidence must be a JSON array of {label, present, note, quote}.", row, claimId, "evidence"));
      return [];
    }
  }
  if (!Array.isArray(raw)) {
    issues.push(issue("Evidence must be a list.", row, claimId, "evidence"));
    return [];
  }
  const items: EvidenceItem[] = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      issues.push(issue(`Evidence item ${index + 1} is not an object.`, row, claimId, "evidence"));
      return;
    }
    const item = entry as Record<string, unknown>;
    const label = asText(item.label);
    const present = asBool(item.present);
    if (!label) {
      issues.push(issue(`Evidence item ${index + 1} needs a label.`, row, claimId, "evidence"));
      return;
    }
    if (present === null) {
      issues.push(issue(`Evidence "${label}" needs present true or false.`, row, claimId, "evidence"));
      return;
    }
    items.push({
      label,
      present,
      note: asText(item.note) ?? "",
      quote: asText(item.quote) ?? undefined,
    });
  });
  return items;
}

function parseSignals(source: Record<string, unknown>, row: number | null, claimId: string | null, issues: ImportIssue[]): Signals | null {
  const nested =
    source.signals && typeof source.signals === "object" && !Array.isArray(source.signals)
      ? (source.signals as Record<string, unknown>)
      : source;
  const signals = {} as Signals;
  let ok = true;
  for (const key of SIGNAL_KEYS) {
    const value = asBool(nested[key]);
    if (value === null) {
      issues.push(issue(`Signal ${key} must be true or false.`, row, claimId, key));
      ok = false;
    } else {
      signals[key] = value;
    }
  }
  return ok ? signals : null;
}

export function validateClaimRecord(
  source: Record<string, unknown>,
  row: number | null,
): { claim: Claim | null; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const id = asText(source.id);
  if (!id) issues.push(issue("Claim id is required.", row, null, "id"));
  const insured = asText(source.insured);
  if (!insured) issues.push(issue("Insured name is required.", row, id, "insured"));
  const line = asText(source.line) as Line | null;
  if (!line || !LINES.includes(line)) {
    issues.push(issue("Line must be Auto, Property, or Commercial.", row, id, "line"));
  }
  const lossDate = asText(source.lossDate);
  if (!lossDate || !isIsoDateFormat(lossDate) || !parseIsoDate(lossDate)) {
    issues.push(issue("Date of loss must be a real YYYY-MM-DD day.", row, id, "lossDate"));
  }
  const statuteYears = asNumber(source.statuteYears);
  if (statuteYears === null || !Number.isInteger(statuteYears) || statuteYears < 1) {
    issues.push(issue("statuteYears must be a whole number of years, 1 or more.", row, id, "statuteYears"));
  }
  const paidIndemnity = asNumber(source.paidIndemnity);
  if (paidIndemnity === null || paidIndemnity < 0) {
    issues.push(issue("paidIndemnity must be a number 0 or more.", row, id, "paidIndemnity"));
  }
  const paidAlae = asNumber(source.paidAlae) ?? 0;
  if (paidAlae < 0) issues.push(issue("paidAlae cannot be negative.", row, id, "paidAlae"));
  const deductibleApplies = asBool(source.deductibleApplies);
  if (deductibleApplies === null) {
    issues.push(issue("deductibleApplies must be true or false.", row, id, "deductibleApplies"));
  }
  const deductibleAmount = asNumber(source.deductibleAmount) ?? 0;
  const notes = asText(source.notes);
  if (!notes) issues.push(issue("Claim notes are required. The desk scores from the file's own words.", row, id, "notes"));
  const signals = parseSignals(source, row, id, issues);
  const evidence = parseEvidence(source.evidence, row, id, issues);
  if (evidence.length === 0) {
    issues.push(issue("At least one evidence item is required.", row, id, "evidence"));
  }
  if (issues.length > 0 || !id || !insured || !line || !lossDate || statuteYears === null || paidIndemnity === null || deductibleApplies === null || !notes || !signals) {
    return { claim: null, issues };
  }
  const claim: Claim = {
    id,
    insured,
    line,
    lossDate,
    statuteYears,
    jurisdiction: asText(source.jurisdiction) ?? "Desk model",
    paidIndemnity,
    paidAlae,
    deductibleApplies,
    deductibleAmount,
    scene: asText(source.scene) ?? notes,
    notes,
    account: asText(source.account) ?? notes,
    adverseName: asText(source.adverseName),
    adverseCarrier: asText(source.adverseCarrier),
    adversePolicy: asText(source.adversePolicy),
    signals,
    evidence,
  };
  return { claim, issues };
}

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      current.push(field);
      field = "";
    } else if (char === "\n") {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || current.length > 0) {
    current.push(field);
    rows.push(current);
  }
  if (rows.length === 0) return [];
  const header = rows[0].map((cell) => cell.trim());
  return rows.slice(1).filter((row) => row.some((cell) => cell.trim() !== "")).map((row) => {
    const record: Record<string, string> = {};
    header.forEach((key, index) => {
      record[key] = row[index] ?? "";
    });
    return record;
  });
}

export function parseClaimImport(filename: string, text: string): ImportResult {
  const issues: ImportIssue[] = [];
  const claims: Claim[] = [];
  const lower = filename.toLowerCase();
  let records: Record<string, unknown>[] = [];

  if (lower.endsWith(".csv")) {
    records = parseCsv(text);
    if (records.length === 0) {
      issues.push(issue("The CSV has a header but no claim rows.", null, null, null));
    }
  } else {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return { claims: [], issues: [issue("The claims file is not valid JSON.", null, null, null)] };
    }
    if (Array.isArray(parsed)) {
      records = parsed as Record<string, unknown>[];
    } else if (parsed && typeof parsed === "object") {
      const body = parsed as Record<string, unknown>;
      if (body.format && body.format !== IMPORT_FORMAT) {
        issues.push(issue(`Unknown import format "${String(body.format)}". Use ${IMPORT_FORMAT}.`, null, null, "format"));
      }
      if (!Array.isArray(body.claims)) {
        return { claims: [], issues: [issue("JSON import needs a claims array.", null, null, "claims")] };
      }
      records = body.claims as Record<string, unknown>[];
    } else {
      return { claims: [], issues: [issue("JSON import must be an object or an array of claims.", null, null, null)] };
    }
  }

  const seen = new Set<string>();
  records.forEach((record, index) => {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      issues.push(issue("Each claim must be an object.", index + 1, null, null));
      return;
    }
    const result = validateClaimRecord(record, index + 1);
    issues.push(...result.issues);
    if (!result.claim) return;
    if (seen.has(result.claim.id)) {
      issues.push(issue(`Claim id ${result.claim.id} appears more than once.`, index + 1, result.claim.id, "id"));
      return;
    }
    seen.add(result.claim.id);
    claims.push(result.claim);
  });

  return { claims: issues.length > 0 ? [] : claims, issues };
}

export const CSV_COLUMNS = [
  "id",
  "insured",
  "line",
  "lossDate",
  "statuteYears",
  "jurisdiction",
  "paidIndemnity",
  "paidAlae",
  "deductibleApplies",
  "deductibleAmount",
  "scene",
  "notes",
  "account",
  "adverseName",
  "adverseCarrier",
  "adversePolicy",
  "citation",
  "impactConsistent",
  "insuredStatement",
  "adverseAdmission",
  "witness",
  "wordVsWord",
  "contractualIndemnity",
  "evidence",
] as const;
