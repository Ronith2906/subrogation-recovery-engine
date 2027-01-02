"use client";

import { useState, type ReactNode } from "react";
import {
  Check,
  Circle,
  CircleCheck,
  CircleDot,
  CircleMinus,
  CircleX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { trustCall } from "@/lib/browser-log";
import { decisionLabel, money } from "@/lib/format";
import type { ClaimTrustView, SignOffStatus, TrustActor } from "@/trust/types";

export function TrustPanel({
  claimId,
  trust,
  onChanged,
  pilot = false,
}: {
  claimId: string;
  trust: ClaimTrustView | null;
  onChanged: (trust: ClaimTrustView) => void;
  pilot?: boolean;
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
      const { ok, body } = await trustCall<{ trust?: ClaimTrustView }>(
        `/api/trust/claims/${claimId}/sign-off`,
        { action, decisionHash: latest.decisionHash, rationale },
        pilot ? {} : { authorization: `Bearer ${token}` },
      );
      if (!ok || !body.trust) {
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

  const failed = latest ? latest.checks.filter((check) => !check.pass).length : 0;
  const pending = Boolean(latest?.requiresSignOff && latest.signOffStatus === "pending");

  return (
    <section aria-labelledby="why" className="mt-6 rounded-md border border-border bg-card">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="why" className="condensed text-xl font-semibold tracking-tight">
              Why the desk decided this
            </h2>
            <p className="mt-1 max-w-[68ch] text-sm leading-6 text-muted-foreground">
              {engine
                ? "The compliance engine's AI read the claim notes and quoted each signal it used. Fixed rules made the decision, every step is in a tamper-evident log, and a named reviewer signs off."
                : "Each decision is written to a tamper-evident log, checked by a versioned supervisor, and signed off by a reviewer before it is final."}
            </p>
          </div>
          {latest && <StatusPill status={latest.signOffStatus} final={latest.final} />}
        </div>
      </div>

      {!latest ? (
        <p className="px-5 py-5 text-sm text-muted-foreground sm:px-6">
          Build the case to write the first decision record for this claim.
        </p>
      ) : (
        <div className="divide-y divide-border">
          <Block title="Who has to sign">
            <ol className="grid gap-3 sm:grid-cols-3">
              <FlowStep
                state="done"
                title={`Built by ${latest.builtBy.name}`}
                detail={`${roleLabel(latest.builtBy.role)} scored it ${decisionLabel(latest.decision).toLowerCase()}`}
              />
              <FlowStep
                state={
                  !latest.requiresSignOff
                    ? "skipped"
                    : latest.signOffStatus === "pending"
                      ? "current"
                      : latest.signOffStatus === "rejected"
                        ? "stopped"
                        : "done"
                }
                title={
                  !latest.requiresSignOff
                    ? "No sign-off needed"
                    : latest.signedBy
                      ? `${latest.signOffStatus === "rejected" ? "Rejected" : "Approved"} by ${latest.signedBy.name}`
                      : "Waiting on a reviewer"
                }
                detail={
                  latest.signers && latest.signers.length > 1
                    ? `Signed by ${latest.signers.map((signer) => signer.name).join(", ")}. Credited to ${latest.signedBy?.name ?? "the last approver"}.`
                    : latest.signedBy && latest.rationale
                      ? `\u201c${latest.rationale}\u201d`
                      : latest.signOffReasons.map(plainReason).join(" ") ||
                        "The rule does not ask for a second person."
                }
              />
              <FlowStep
                state={latest.final ? "done" : latest.signOffStatus === "rejected" ? "stopped" : "waiting"}
                title={latest.final ? "Final" : latest.signOffStatus === "rejected" ? "Sent back" : "Not final yet"}
                detail={
                  latest.final
                    ? "The decision stands as recorded."
                    : latest.signOffStatus === "rejected"
                      ? "Rebuild the case after the file changes."
                      : "A demand stays a draft until this step."
                }
              />
            </ol>
            {ai && ai.reviews.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm">
                {ai.reviews.map((review) => (
                  <li key={review.role}>
                    <span className="font-medium">{review.role}</span>{" "}
                    <span className="text-muted-foreground">
                      {review.status}
                      {review.decidedBy ? `, ${review.decision} by ${review.decidedBy}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          {pending && (
            <div className="bg-hold/5 px-5 py-5 sm:px-6">
              <h3 className="text-sm font-medium">Sign off on this decision</h3>
              <p className="mt-1 max-w-[68ch] text-sm leading-6 text-muted-foreground">
                Your sign-off is tied to this exact record. If the file changes,
                the desk writes a new record and asks again.
              </p>
              <div className={`mt-4 grid gap-4 ${pilot ? "" : "sm:grid-cols-[minmax(0,16rem)_1fr]"}`}>
                {!pilot && (
                  <label className="block text-sm font-medium">
                    {engine ? "Your compliance engine token" : "Reviewer token"}
                    <input
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                      type={engine ? "password" : "text"}
                      autoComplete="off"
                      value={engine && token === "demo-reviewer" ? "" : token}
                      onChange={(event) => setToken(event.target.value)}
                    />
                    {!engine && (
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        The demo reviewer token is demo-reviewer.
                      </span>
                    )}
                  </label>
                )}
                <label className="block text-sm font-medium">
                  Why you are signing
                  <textarea
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal"
                    rows={2}
                    value={rationale}
                    onChange={(event) => setRationale(event.target.value)}
                  />
                </label>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" disabled={busy} onClick={() => sign("approve")} className="h-9 px-3">
                  Approve this decision
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => sign("reject")}
                  className="h-9 px-3"
                >
                  Reject this decision
                </Button>
              </div>
            </div>
          )}

          {ai && (
            <Block title="What the AI read">
              <p className="max-w-[68ch] text-sm leading-6">
                {ai.error
                  ? `There is no AI reading for this file (${ai.error}), so a person has to check it.`
                  : `Read by ${ai.model ?? "the model"} with prompt ${ai.promptVersion ?? "unversioned"}. Each quote below was found word for word in the claim notes. Anything the model could not quote was dropped.`}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Engine status {ai.status}.
                {ai.assignedTo.length > 0 ? ` Waiting on ${ai.assignedTo.join(" and ")}.` : ""}{" "}
                {ai.evidenceValid && ai.reproduced
                  ? "Replaying the log reproduces this decision."
                  : "Replaying the log did not reproduce this decision."}
              </p>
            </Block>
          )}

          <Block
            title={engine ? "Playbook rules that ran" : "Supervisor checks"}
            aside={failed === 0 ? "All passed" : `${failed} failed`}
          >
            <ul className="space-y-3">
              {latest.checks.map((check, index) => (
                <li key={`${check.id}-${index}`} className="grid grid-cols-[1.25rem_1fr] gap-2 text-sm">
                  {check.pass ? (
                    <Check aria-hidden className="mt-0.5 size-4 text-release" />
                  ) : (
                    <X aria-hidden className="mt-0.5 size-4 text-destructive" />
                  )}
                  <span>
                    <span className="leading-6">{check.reason}</span>
                    <span className="block text-xs text-muted-foreground">
                      {check.pass ? "Passed" : "Failed"}, {check.id} version {check.version}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Block>

          <Block title={engine ? "Evidence the AI cited" : "What the file says"}>
            {latest.sourceQuotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No quotes were recorded for this decision.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {latest.sourceQuotes.map((item, index) => (
                  <li key={`${item.label}-${index}`} className="text-sm">
                    <p className={item.present ? "font-medium" : "text-muted-foreground"}>
                      {item.label}
                      {!item.present && " (not on the file)"}
                    </p>
                    <blockquote className="mt-1 border-l-2 border-primary/40 pl-3 text-sm leading-6 text-muted-foreground">
                      {item.quote}
                    </blockquote>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <details className="px-5 py-4 sm:px-6">
            <summary className="cursor-pointer text-sm font-medium">
              Record and replay details{" "}
              <span className="font-normal text-muted-foreground">
                ({trust?.chain.valid ? "log intact" : trust?.chain.problem ?? "log not checked"})
              </span>
            </summary>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <Detail term="Rule version" value={latest.ruleVersion} />
              <Detail term="Supervisor version" value={latest.supervisorVersion} />
              <div className="sm:col-span-2">
                <Detail term="Decision hash" value={latest.decisionHash} />
              </div>
              {ai && (
                <div className="sm:col-span-2">
                  <Detail term="Replay in the compliance engine" value={`/replay/${ai.documentId}`} />
                </div>
              )}
            </dl>
            <h3 className="mt-4 text-sm font-medium">Log entries</h3>
            <ol className="mt-2 space-y-2">
              {(trust?.records ?? []).map((record) => (
                <li key={record.seq} className="text-sm">
                  <span className="figures">
                    {record.seq}. {record.eventType}
                  </span>
                  <span className="mt-0.5 block font-mono text-[11px] break-all text-muted-foreground">
                    {record.entryHash}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}
    </section>
  );
}

function Block({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <div className="px-5 py-5 sm:px-6">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        {aside && <p className="text-xs text-muted-foreground">{aside}</p>}
      </div>
      {children}
    </div>
  );
}

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="mt-0.5 font-mono text-xs break-all">{value}</dd>
    </div>
  );
}

type FlowState = "done" | "current" | "waiting" | "stopped" | "skipped";

const flowIcon: Record<FlowState, ReactNode> = {
  done: <CircleCheck aria-hidden className="size-4 text-release" />,
  current: <CircleDot aria-hidden className="size-4 text-hold" />,
  waiting: <Circle aria-hidden className="size-4 text-muted-foreground" />,
  stopped: <CircleX aria-hidden className="size-4 text-destructive" />,
  skipped: <CircleMinus aria-hidden className="size-4 text-muted-foreground" />,
};

function FlowStep({ state, title, detail }: { state: FlowState; title: string; detail: string }) {
  return (
    <li
      className={`rounded-md border p-3 ${state === "current" ? "border-hold/50 bg-hold/5" : "border-border"}`}
      aria-current={state === "current" ? "step" : undefined}
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        {flowIcon[state]}
        {title}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
    </li>
  );
}

function StatusPill({
  status,
  final,
}: {
  status: SignOffStatus;
  final: boolean;
}) {
  const label = final
    ? "Final"
    : status === "pending"
      ? "Waiting on sign-off"
      : status === "rejected"
        ? "Rejected by the reviewer"
        : "Not final";
  const tone = final
    ? "border-release/40 bg-release/10 text-release"
    : status === "rejected"
      ? "border-destructive/40 bg-destructive/10 text-destructive"
      : "border-hold/40 bg-hold/10 text-hold";
  return (
    <p className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-medium ${tone}`}>
      {label}
    </p>
  );
}

/**
 * The desk records sign-off reasons in a fixed machine form, because they are
 * part of the hashed record. Say them in plain words here; anything unknown,
 * such as an engine rule id, is shown as recorded.
 */
function plainReason(reason: string): string {
  const highValue = /^high-value: net recovery ([\d.]+) is at or above the ([\d.]+) review threshold$/.exec(reason);
  if (highValue) {
    return `The net recovery of ${money(Number(highValue[1]))} is at or above ${money(Number(highValue[2]))}, so a second person has to sign.`;
  }
  if (reason.startsWith("file-or-toll flag:")) {
    return "Fewer than 30 days remain before the lawsuit deadline, so a second person has to sign.";
  }
  if (reason === "flagged: the clock is inside 60 days") {
    return "Fewer than 60 days remain on the desk clock, so a second person has to sign.";
  }
  return reason;
}

function roleLabel(role: TrustActor["role"]): string {
  if (role === "examiner") return "The examiner";
  if (role === "admin") return "The admin";
  return "The reviewer";
}
