import type { DatabaseSync } from "node:sqlite";
import type { EvidenceStore } from "../trust/store";
import { TrustRefusal, type TrustActor } from "../trust/types";

export const LETTER_STATES = [
  "approved",
  "sent",
  "response_received",
  "payment_partial",
  "payment_full",
  "escalated",
  "closed",
] as const;

export type LetterState = (typeof LETTER_STATES)[number];

const NEXT: Record<LetterState, LetterState[]> = {
  approved: ["sent", "closed"],
  sent: ["response_received", "escalated", "closed"],
  response_received: ["payment_partial", "payment_full", "escalated", "closed"],
  payment_partial: ["payment_partial", "payment_full", "escalated", "closed"],
  payment_full: ["closed"],
  escalated: ["payment_partial", "payment_full", "closed"],
  closed: [],
};

export interface LetterRecord {
  claimId: string;
  state: LetterState;
  demandAmount: string;
  paidAmount: string;
  updatedAt: string;
}

function asState(value: string, stored = false): LetterState {
  if ((LETTER_STATES as readonly string[]).includes(value)) return value as LetterState;
  throw new TrustRefusal(
    stored ? 500 : 422,
    stored ? "stored letter state is not valid" : `Unknown letter state "${value}".`,
  );
}

export function getLetter(db: DatabaseSync, orgId: string, claimId: string): LetterRecord | null {
  const row = db
    .prepare(
      `SELECT claim_id, state, demand_amount, paid_amount, updated_at
       FROM letters WHERE org_id = ? AND claim_id = ?`,
    )
    .get(orgId, claimId) as
    | {
        claim_id: string;
        state: string;
        demand_amount: string;
        paid_amount: string;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    claimId: row.claim_id,
    state: asState(row.state, true),
    demandAmount: row.demand_amount,
    paidAmount: row.paid_amount,
    updatedAt: row.updated_at,
  };
}

export function ensureApprovedLetter(
  db: DatabaseSync,
  orgId: string,
  claimId: string,
  demandAmount: string,
): LetterRecord {
  const existing = getLetter(db, orgId, claimId);
  if (existing) return existing;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO letters (org_id, claim_id, state, demand_amount, paid_amount, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(orgId, claimId, "approved", demandAmount, "0.00", now);
  return {
    claimId,
    state: "approved",
    demandAmount,
    paidAmount: "0.00",
    updatedAt: now,
  };
}

export async function transitionLetter(
  db: DatabaseSync,
  store: EvidenceStore,
  orgId: string,
  actor: TrustActor,
  input: {
    claimId: string;
    to: string;
    note: string;
    amount?: string;
    demandAmount: string;
  },
): Promise<LetterRecord> {
  if (actor.role !== "examiner" && actor.role !== "reviewer" && actor.role !== "admin") {
    throw new TrustRefusal(403, "Only a desk user can record a letter transition.");
  }
  const to = asState(input.to);
  const current = ensureApprovedLetter(db, orgId, input.claimId, input.demandAmount);
  if (!NEXT[current.state].includes(to)) {
    throw new TrustRefusal(
      422,
      `A letter in ${current.state} cannot move to ${to}.`,
    );
  }
  const note = input.note.trim();
  if (!note) throw new TrustRefusal(422, "A note is required for every letter transition.");

  let paid = current.paidAmount;
  if (to === "payment_partial" || to === "payment_full") {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new TrustRefusal(422, "Record the payment amount in dollars.");
    }
    const nextPaid = to === "payment_full" ? Number(current.demandAmount) : Number(current.paidAmount) + amount;
    if (to === "payment_partial" && nextPaid >= Number(current.demandAmount)) {
      throw new TrustRefusal(422, "A partial payment must stay under the demand amount. Use payment_full when the demand is paid.");
    }
    paid = nextPaid.toFixed(2);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE letters SET state = ?, paid_amount = ?, updated_at = ? WHERE org_id = ? AND claim_id = ?`,
  ).run(to, paid, now, orgId, input.claimId);

  await store.append(
    "letter_transition",
    {
      claimId: input.claimId,
      from: current.state,
      to,
      note,
      paidAmount: paid,
      demandAmount: current.demandAmount,
      recordedBy: actor,
      mailed: false,
    },
    input.claimId,
  );

  return {
    claimId: input.claimId,
    state: to,
    demandAmount: current.demandAmount,
    paidAmount: paid,
    updatedAt: now,
  };
}
