# Subrogation Recovery Engine

A multi-agent system for property and casualty insurers. It looks for money left on the table in subrogation: claims that can still be recovered from the party who should have paid.

The engine is meant to:

- Find claims that are still recoverable
- Build the case from the claim file
- Draft the demand
- Hold the draft behind a confidence gate
- Keep an audit trail of what was decided and why

## Status

This repository started as the concept home for the subrogation thesis — the product intent, the architecture thinking, and the design philosophy. The agent pipeline was built out separately and evolved into a broader system.

**Evolution:** The pipeline, evidence chain, deterministic supervisor, and playbook-driven rule engine from this concept now live in [ai-compliance-engine](https://github.com/Ronith2906/ai-compliance-engine) — a working backend with auth, hash-chained audit trails, machine-evaluable playbook rules, and a replay path that reconstructs any AI decision end to end. Subrogation was the proving ground; the compliance engine is the productized version of that pattern applied to regulated workflows.

This repo remains the project narrative: why subrogation, why reconstructability, and how the thesis grew from one vertical into infrastructure.

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Ronith2906.
