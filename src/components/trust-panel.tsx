"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ClaimTrustView } from "@/trust/types";

export function TrustPanel({
  claimId,
  trust,
  onChanged,
}: {
  claimId: string;
  trust: ClaimTrustView | null;
  onChanged: (trust: ClaimTrustView) => void;
}) {
  const [token, setToken] = useState("demo-reviewer");
  const [rationale, setRationale] = useState("Reviewed the hashed decision record.");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const latest = trust?.latest ?? null;
  const engine = trust?.mode === "engine";
  const ai = latest?.ai ?? null;

  async function sign(action: "approve" | "reject") {
    if (!latest) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/trust/claims/${claimId}/sign-off`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          decisionHash: latest.decisionHash,
          rationale,
        }),
      });
      const body = (await response.json()) as { error?: string; trust?: ClaimTrustView };
      if (!response.ok || !body.trust) {
        setError(body.error ?? "Sign-off failed.");
        return;
      }
      onChanged(body.trust);
    } catch {
      setError("Sign-off failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 border border-border bg-card p-5">
      <h2 className="font-heading text-xl">Trust panel</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {engine
          ? "The compliance engine is the trust layer: its AI reads the claim notes and cites each signal, fixed rules decide, every step is in its hash-chained log, and a named reviewer signs off."
          : "Hash-chained evidence, versioned supervisor checks, and examiner sign-off. Decisions are computed on the server. Demo reviewer token: demo-reviewer."}
      </p>

      {!latest ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Build the case to write the first evidence record for this claim.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{latest.decision}</Badge>
            <Badge variant="outline">
              {latest.final ? "Final" : "Waiting on sign-off"}
            </Badge>
            <Badge variant="outline">{latest.signOffStatus}</Badge>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                Rule version
              </dt>
              <dd className="mt-1 font-mono text-xs">{latest.ruleVersion}</dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                Supervisor version
              </dt>
              <dd className="mt-1 font-mono text-xs">{latest.supervisorVersion}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                Decision hash
              </dt>
              <dd className="mt-1 break-all font-mono text-xs">{latest.decisionHash}</dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                Built by
              </dt>
              <dd className="mt-1 text-sm">
                {latest.builtBy.name} · {latest.builtBy.role}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                Chain
              </dt>
              <dd className="mt-1 text-sm">
                {trust?.chain.valid ? "Intact" : trust?.chain.problem ?? "Not checked"}
              </dd>
            </div>
          </dl>

          {ai && (
            <div className="border border-border p-4">
              <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
                Why: what the AI read
              </h3>
              <p className="mt-2 text-sm leading-6">
                {ai.error
                  ? `No AI reading: ${ai.error}. A person has to check this file.`
                  : `Read by ${ai.model ?? "the model"} (${ai.promptVersion ?? "prompt"}). Every quote below was found word for word in the claim notes; anything it could not quote was dropped.`}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Engine status: {ai.status}
                {ai.assignedTo.length > 0 ? ` · waiting on ${ai.assignedTo.join(", ")}` : ""}
                {" · "}
                {ai.evidenceValid && ai.reproduced ? "replay reproduces the decision" : "replay did not reproduce the decision"}
              </p>
              {ai.reviews.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {ai.reviews.map((review) => (
                    <li key={review.role}>
                      {review.role}: {review.status}
                      {review.decidedBy ? ` by ${review.decidedBy} (${review.decision})` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">
                Replay: /replay/{ai.documentId}
              </p>
            </div>
          )}

          <div>
            <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
              {engine ? "Playbook rules" : "Supervisor checks"}
            </h3>
            <ul className="mt-2 space-y-2">
              {latest.checks.map((check, index) => (
                <li key={`${check.id}-${index}`} className="text-sm">
                  <span className="font-mono text-xs">
                    {check.pass ? "PASS" : "FAIL"}
                  </span>{" "}
                  {check.id} · {check.version}
                  <span className="mt-0.5 block text-muted-foreground">
                    {check.reason}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
              {engine ? "Evidence the AI cited" : "Source quotes"}
            </h3>
            <ul className="mt-2 space-y-2">
              {latest.sourceQuotes.map((item, index) => (
                <li key={`${item.label}-${index}`} className="text-sm">
                  <span className={item.present ? "" : "text-muted-foreground"}>
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {item.quote}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
              Evidence chain
            </h3>
            <ol className="mt-2 space-y-2">
              {(trust?.records ?? []).map((record) => (
                <li key={record.seq} className="text-sm">
                  <span className="font-mono text-xs">
                    #{record.seq} {record.eventType}
                  </span>
                  <span className="mt-0.5 block break-all font-mono text-[11px] text-muted-foreground">
                    {record.entryHash}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {latest.requiresSignOff && latest.signOffStatus === "pending" && (
            <div className="border border-hold/40 bg-hold/10 p-4">
              <p className="text-sm leading-6">
                This release is not final. {latest.signOffReasons.join(" ")}
              </p>
              <label className="mt-3 block text-xs tracking-wide text-muted-foreground uppercase">
                {engine ? "Your compliance engine token" : "Reviewer token"}
                <input
                  className="mt-1 w-full border border-border bg-background px-3 py-2 font-mono text-sm"
                  type={engine ? "password" : "text"}
                  value={engine && token === "demo-reviewer" ? "" : token}
                  onChange={(event) => setToken(event.target.value)}
                />
              </label>
              <label className="mt-3 block text-xs tracking-wide text-muted-foreground uppercase">
                Rationale
                <textarea
                  className="mt-1 w-full border border-border bg-background px-3 py-2 text-sm"
                  rows={3}
                  value={rationale}
                  onChange={(event) => setRationale(event.target.value)}
                />
              </label>
              {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => sign("approve")}
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => sign("reject")}
                >
                  Reject
                </Button>
              </div>
            </div>
          )}

          {latest.signedBy && (
            <p className="text-sm">
              Signed by {latest.signedBy.name}: {latest.rationale}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
