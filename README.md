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

The six sample files still walk the same way on today's clock, the demo clock, and any pinned `RECOVERY_DESK_AS_OF`: three ready to demand, CLM-19007 held for the carrier, and two closed. Sample dates of loss shift with the desk clock so CLM-20115 stays 46 days from its lawsuit deadline and does not expire as the calendar moves.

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

### Trust layer

Recovery Desk remains the domain layer: scoring, demand letters, and release gates. The trust layer is a separate module behind server API routes. The browser cannot submit its own scores. Build the case posts only the claim id and an optional carrier overlay; the server loads the sample file, runs the desk, runs the supervisor, and writes the evidence record.

The trust layer currently uses a local hash-chained JSONL log at `data/evidence.jsonl`. That file is gitignored. The typed `TrustLayer` interface is the swap point for [ai-compliance-engine](https://github.com/Ronith2906/ai-compliance-engine) later:

| Recovery Desk trust layer | ai-compliance-engine |
| --- | --- |
| `src/trust/store.ts` hash chain, canonical JSON, refused floats | `app/evidence/store.py` |
| `src/trust/supervisor.ts` versioned non-LLM checks | `app/supervisor/engine.py` and playbook rule versions |
| `POST /api/trust/claims/:id/sign-off` bound to the decision hash | `POST /decisions/{id}` bound to `document_sha256` |
| `GET /api/trust/verify-chain` | `GET /verify-chain` |
| claim evidence records | `GET /replay/{document_id}` |

A later HTTP client can implement the same `TrustLayer` interface and call those routes without changing the desk scoring code.

Supervisor checks, each pass or fail with a reason, reuse the desk gate helpers: proof of payment, liability-signal evidence, named adverse party, valid loss date, and a deadline that has not run. Rule versions are `recovery-desk.rules.v2` and `recovery-desk.supervisor.v1`.

A release that is high-value or flagged goes to the review queue and is not final until a reviewer signs off. The default high-value threshold is net recovery of $10,000, configurable with `RECOVERY_DESK_HIGH_VALUE_NET`. CLM-20115 is flagged because the clock is inside 60 days. CLM-19550 is high-value. CLM-18442 can release without sign-off. Any demand that is waiting on sign-off, or whose release was rejected, stays marked `DRAFT. Do not send.` After approval the trust panel credits the highest-authority person who signed, and lists every signer when more than one person signed.

Demo tokens, override with env:

```bash
# examiner builds the case; reviewer signs off
# RECOVERY_DESK_EXAMINER_TOKEN=demo-examiner
# RECOVERY_DESK_REVIEWER_TOKEN=demo-reviewer
```

The desk uses `demo-examiner` when you choose **Build the case**. On a queued file, open the trust panel, keep or paste `demo-reviewer`, and approve or reject. The actor who built the case cannot approve it. Approvals are bound to the hash of the exact decision record; rebuild the case and the old hash is stale.

```bash
curl -s http://127.0.0.1:4177/api/trust/verify-chain
```

### Public demo: the log lives in each visitor's browser

A serverless host such as Vercel runs each API call on its own instance and does not share files between them, so a file log written by Build the case is gone when Approve runs. On Vercel without the compliance engine, the desk keeps the hash-chained log in the visitor's own browser (`localStorage`) instead. Each trust call sends that log, the server checks every hash before it uses it, runs the same desk, supervisor and sign-off rules on it, and sends back the updated log. A damaged or full log is refused and the browser starts a new one.

Anyone can rewrite a log they hold, so this mode is for the demo only and is not evidence. Set `RECOVERY_DESK_TRUST_STORE=browser` to use it anywhere, or `RECOVERY_DESK_TRUST_STORE=file` to keep the file log on Vercel. With `COMPLIANCE_ENGINE_URL` and `COMPLIANCE_ENGINE_TOKEN` set, the engine's own log is used and this mode is off.

### Using ai-compliance-engine as the trust layer

Set two variables and the desk sends every **Build the case** to [ai-compliance-engine](https://github.com/Ronith2906/ai-compliance-engine) instead of the local log:

```bash
COMPLIANCE_ENGINE_URL=http://127.0.0.1:8000 \
COMPLIANCE_ENGINE_TOKEN=<the desk's system token> \
npm run dev
```

Create that token in the engine with `python -m app.users add "Recovery Desk feed" --system --can upload --by ... --reason ...`, and run `python -m app.playbook.seed` there for the subrogation rules.

- The desk still scores the file and proposes release, hold or close.
- The engine's AI reads the claim notes and must quote a sentence for every liability signal, the adverse party and the proof of payment. Quotes that are not in the notes are dropped.
- Fixed playbook rules (no AI) decide: a signal the desk scored but the AI could not quote, a missing adverse party or payment quote, fewer than 30 days to the deadline, or a net recovery of $10,000 or more sends the release to a named Recovery Examiner or Claims Manager.
- The trust panel shows the AI's quotes, the rules that fired and the engine's replay. Reviewers sign off with their own engine token, bound to the hash of the exact file assessed.
- Without an API key in the engine, every file goes to a person as "could not verify".
- The desk's system user can only upload, so the panel checks each claim's own entries through the engine's replay. `GET /api/trust/verify-chain` checks the whole chain when called with a reviewer's or auditor's engine token.

### Pilot mode

The sample book stays the default. Set `RECOVERY_DESK_MODE=pilot` to run a single-carrier pilot with real claims. Pilot mode needs Node 22 or later for the built-in SQLite module.

```bash
RECOVERY_DESK_MODE=pilot \
RECOVERY_DESK_ADMIN_EMAIL=admin@carrier.example \
RECOVERY_DESK_ADMIN_PASSWORD='choose-a-long-password' \
RECOVERY_DESK_ORG_NAME='Northline Indemnity' \
npm run dev
```

On first start the desk creates that organization and admin. Sign in at `/login`. Demo tokens are refused. An admin can add examiners, reviewers, and other admins at `/admin`. Examiners import claims. Reviewers and admins sign off. The person who built a case still cannot approve it.

Pilot data lives in SQLite at `data/pilot.db` (`RECOVERY_DESK_DB_PATH`) and uploaded files under `data/uploads` (`RECOVERY_DESK_UPLOAD_DIR`). Every tenant table is keyed by `org_id`. Each organization has its own hash-chained evidence log. The schema uses plain SQL types so the same layout can move to Postgres later: keep the repository modules, swap the driver, and keep hashing the canonical evidence records the same way.

The public demo is unchanged: sample claims, demo tokens, and the JSONL or browser `localStorage` log.

#### Import

Open `/import` and upload a JSON or CSV claims file, plus optional PDF or image documents named `CLAIMID__filename.pdf`. The desk validates every row and refuses the whole import if anything is wrong. The format is documented in [docs/import-format.md](docs/import-format.md).

#### Letter lifecycle

After a release is final, the claim page can record what happened to the demand. The desk still does not send mail. States: `approved` → `sent` → `response_received` → `payment_partial` or `payment_full` → `closed`. From `sent` or `response_received` the file can move to `escalated` (arbitration). Every transition is written to the evidence log with `mailed: false`.

#### Pilot environment variables

| Variable | Purpose |
| --- | --- |
| `RECOVERY_DESK_MODE=pilot` | Turn on accounts, SQLite, import, and letter tracking |
| `RECOVERY_DESK_DB_PATH` | SQLite file. Default `data/pilot.db` |
| `RECOVERY_DESK_UPLOAD_DIR` | Uploaded documents. Default `data/uploads` |
| `RECOVERY_DESK_ADMIN_EMAIL` | First admin email |
| `RECOVERY_DESK_ADMIN_PASSWORD` | First admin password, at least 10 characters |
| `RECOVERY_DESK_ORG_NAME` | Organization name. Default `Pilot carrier` |
| `RECOVERY_DESK_AS_OF` / `RECOVERY_DESK_DEMO_CLOCK` | Same desk clock as the demo |
| `RECOVERY_DESK_HIGH_VALUE_NET` | Sign-off threshold |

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
