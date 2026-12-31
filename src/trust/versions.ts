/** Domain scoring and demand rules from the Recovery Desk engine. */
export const DESK_RULE_VERSION = "recovery-desk.rules.v2";

/** Deterministic supervisor checks that must pass before a release is final. */
export const SUPERVISOR_VERSION = "recovery-desk.supervisor.v1";

export const SUPERVISOR_RULES = {
  proofOfPayment: {
    id: "proof_of_payment",
    version: SUPERVISOR_VERSION,
  },
  signalEvidence: {
    id: "liability_signal_evidence",
    version: SUPERVISOR_VERSION,
  },
  adverseParty: {
    id: "adverse_party_named",
    version: SUPERVISOR_VERSION,
  },
  lossDate: {
    id: "loss_date_valid",
    version: SUPERVISOR_VERSION,
  },
  deadline: {
    id: "deadline_not_expired",
    version: SUPERVISOR_VERSION,
  },
} as const;
