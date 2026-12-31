# Subrogation Recovery Engine

## Recovery Desk

This repository now contains the working Recovery Desk codebase.

A subrogation desk for a paid claim file. It prices the pursuit, drafts a demand an examiner can send, or refuses the file. The sample book is six fictional claims. Nothing is mailed.

Carriers leave recovery dollars behind because a closed file needs another afternoon. This desk does that afternoon, and it will not send a case it cannot support.

### Walk the book

1. Open the book. Three files are ready to demand, one is a single fact away, and two should stay closed.
2. Open **CLM-18442** and choose **Build the case**. Read the demand.
3. Open **CLM-19007**. The gate holds it. Record the carrier and watch the same rule release the file.
4. Open **CLM-17690**. A burst pipe with no adverse party is closed, and no letter is drafted.

The rule is on the book: liability at least 0.80, collectability at least 0.80, net at least $750 after a pursuit cost of $350 plus 4% of indemnity, a named adverse party, proof of payment, the evidence behind each scored liability signal, a real date of loss, and a desk clock that has not already run. A named carrier collects at 0.92. A name with no carrier stays at 0.55. The clock defaults to today (UTC). Pin the November 17, 2026 demo date with `RECOVERY_DESK_DEMO_CLOCK=1`, or pin any day with `RECOVERY_DESK_AS_OF=YYYY-MM-DD`. When a deductible applies, the demand includes it and notes the reimbursement owed to the insured. Those figures are demo rules, not the statute of any state and not a coverage opinion.

The six sample files still walk the same way on today's clock and on the demo clock: three ready to demand, CLM-19007 held for the carrier, and two closed. CLM-20115 stays ready; as of December 31, 2026 it is inside 30 days of the lawsuit deadline, so the desk flags it for filing or tolling review.

### Run it locally

```bash
npm install
npm test
npm run dev
```

To walk the original November 17, 2026 demo clock:

```bash
RECOVERY_DESK_DEMO_CLOCK=1 npm run dev
```

The desk serves at [http://127.0.0.1:4177](http://127.0.0.1:4177).

## Original concept

This section preserves the original thesis narrative that this repository started with.

A multi-agent system for property and casualty insurers. It looks for money left on the table in subrogation: claims that can still be recovered from the party who should have paid.

The engine is meant to:

- Find claims that are still recoverable
- Build the case from the claim file
- Draft the demand
- Hold the draft behind a confidence gate
- Keep an audit trail of what was decided and why

#### Status

This repository started as the concept home for the subrogation thesis — the product intent, the architecture thinking, and the design philosophy. The agent pipeline was built out separately and evolved into a broader system.

**Evolution:** The pipeline, evidence chain, deterministic supervisor, and playbook-driven rule engine from this concept now live in [ai-compliance-engine](https://github.com/Ronith2906/ai-compliance-engine) — a working backend with auth, hash-chained audit trails, machine-evaluable playbook rules, and a replay path that reconstructs any AI decision end to end. Subrogation was the proving ground; the compliance engine is the productized version of that pattern applied to regulated workflows.

This repo remains the project narrative: why subrogation, why reconstructability, and how the thesis grew from one vertical into infrastructure.

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Ronith2906.
