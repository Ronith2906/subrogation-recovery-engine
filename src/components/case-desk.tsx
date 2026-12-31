"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { TrustPanel } from "@/components/trust-panel";
import { DEMO_CARRIER, DEMO_POLICY, getClaim } from "@/lib/claims";
import { decisionLabel, longDate, money, score } from "@/lib/format";
import type { CaseFile, FactOverlay } from "@/lib/types";
import type { ClaimTrustView } from "@/trust/types";

const tone: Record<"release" | "hold" | "close", string> = {
  release: "border-release/40 bg-release/10 text-release",
  hold: "border-hold/40 bg-hold/10 text-hold",
  close: "border-close/30 bg-close/10 text-close",
};

export function CaseDesk({
  id,
  asOf,
  booked,
}: {
  id: string;
  asOf: string;
  booked: CaseFile;
}) {
  const base = getClaim(id);
  const [overlay, setOverlay] = useState<FactOverlay>({});
  const [built, setBuilt] = useState(false);
  const [step, setStep] = useState(0);
  const [runId, setRunId] = useState(0);
  const [copied, setCopied] = useState(false);
  const [serverFile, setServerFile] = useState<CaseFile | null>(null);
  const [trust, setTrust] = useState<ClaimTrustView | null>(null);
  const [deskError, setDeskError] = useState<string | null>(null);

  const claim = useMemo(() => {
    if (!base) return undefined;
    return {
      ...base,
      adverseCarrier: overlay.adverseCarrier ?? base.adverseCarrier,
      adversePolicy: overlay.adversePolicy ?? base.adversePolicy,
    };
  }, [base, overlay]);

  const file = serverFile ?? booked;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/trust/claims/${id}`)
      .then((response) => response.json())
      .then((body: ClaimTrustView) => {
        if (!cancelled && body.claimId === id) setTrust(body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!built || runId === 0) return;
    const timers: number[] = [];
    for (let i = 1; i <= 5; i += 1) {
      timers.push(window.setTimeout(() => setStep(i), i * 680));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [built, runId]);

  if (!base || !claim || !file || !booked) {
    return (
      <p className="text-sm text-muted-foreground">This file is not on the book.</p>
    );
  }

  async function play(nextOverlay: FactOverlay = overlay) {
    setCopied(false);
    setBuilt(true);
    setStep(0);
    setDeskError(null);
    try {
      const response = await fetch(`/api/trust/claims/${id}/decide`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer demo-examiner",
        },
        body: JSON.stringify({ overlay: nextOverlay }),
      });
      const body = (await response.json()) as {
        error?: string;
        caseFile?: CaseFile;
        trust?: ClaimTrustView;
      };
      if (!response.ok || !body.caseFile || !body.trust) {
        setDeskError(body.error ?? "The desk could not score this file.");
        return;
      }
      setServerFile(body.caseFile);
      setTrust(body.trust);
      setRunId((current) => current + 1);
    } catch {
      setDeskError("The desk could not score this file.");
    }
  }

  function recordCarrier() {
    const next = { adverseCarrier: DEMO_CARRIER, adversePolicy: DEMO_POLICY };
    setOverlay(next);
    void play(next);
  }

  function clearFact() {
    setOverlay({});
    void play({});
  }

  const letter = file.demand?.paragraphs.join("\n\n") ?? "";
  const factRecorded = Boolean(overlay.adverseCarrier);

  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const steps = [
    {
      name: "Intake",
      body: `${money(file.quantum.gross)} indemnity. Loss on ${longDate(claim.lossDate)}. ${
        file.lossDateIssue
          ? "The desk clock cannot run on this date of loss."
          : `${file.statuteDays} days on the desk clock.`
      }`,
    },
    {
      name: "Liability",
      body: `${score(file.liabilityScore)}. ${file.liabilityReasons.join(" ")}`,
    },
    {
      name: "Quantum",
      body: `Expected ${money(file.quantum.expected)}. Pursuit ${money(file.quantum.pursuit)}. Net ${money(file.quantum.net)}. ${
        file.quantum.deductibleApplies
          ? `Deductible ${money(file.quantum.deductible)} applies. Demand ${money(file.quantum.demandAmount)}, of which ${money(file.quantum.insuredReimbursement)} is owed back to the insured.`
          : `No deductible applies. Demand ${money(file.quantum.demandAmount)}.`
      }`,
    },
    {
      name: "Evidence",
      body: evidenceLine(file.evidence),
    },
    {
      name: "Gate",
      body: file.headline,
    },
  ];

  return (
    <>
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Back to the book
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {claim.id} · {claim.line}
          </p>
          <h1 className="mt-2 font-heading text-4xl tracking-tight">{claim.insured}</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">{claim.scene}</p>
        </div>
        <Badge variant="outline" className={`h-7 px-3 ${tone[booked.decision]}`}>
          Book says {decisionLabel(booked.decision)}
        </Badge>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="border border-border bg-card p-5">
          <h2 className="font-heading text-xl">The file</h2>
          <p className="mt-3 text-sm leading-6">{claim.notes}</p>
          <Separator className="my-4" />
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <Fact term="Indemnity" value={money(claim.paidIndemnity)} />
            <Fact term="Paid ALAE" value={money(claim.paidAlae)} />
            <Fact
              term="Deductible"
              value={
                claim.deductibleApplies
                  ? money(claim.deductibleAmount)
                  : "Does not apply"
              }
            />
            <Fact term="Date of loss" value={longDate(claim.lossDate)} />
            <Fact
              term="Desk clock"
              value={
                file.lossDateIssue
                  ? "Held — date of loss"
                  : file.expired
                    ? "Already run"
                    : `${file.statuteDays} days`
              }
            />
            <Fact term="Adverse party" value={claim.adverseName ?? "None"} />
            <Fact term="Carrier" value={claim.adverseCarrier ?? "Not on file"} />
          </dl>
          <Separator className="my-4" />
          <h3 className="text-xs tracking-wide text-muted-foreground uppercase">
            Evidence
          </h3>
          <ul className="mt-3 space-y-2">
            {file.evidence.map((item) => (
              <li key={item.label} className="flex items-start justify-between gap-3 text-sm">
                <span>
                  <span className={item.present ? "" : "text-muted-foreground"}>
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {item.quote ?? item.note}
                  </span>
                </span>
                <span className="font-mono text-[11px] tracking-wide uppercase">
                  {item.present ? "In" : "Out"}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="border border-border bg-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-heading text-xl">The desk</h2>
            <Button type="button" onClick={() => void play()} size="lg" className="h-10 px-4">
              {built ? "Build it again" : "Build the case"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Desk clock {asOf}. Scores are computed on the server.
          </p>
          {deskError && (
            <p className="mt-2 text-sm text-destructive">{deskError}</p>
          )}

          {!built ? (
            <p className="mt-6 text-sm leading-6 text-muted-foreground">
              The book has already scored this file. Nothing on the desk has
              been shown yet. Build the case to watch intake, liability,
              quantum, evidence, and the gate.
            </p>
          ) : step === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">Reading the file…</p>
          ) : (
            <ol className="mt-5 space-y-3">
              {steps.slice(0, step).map((item, index) => (
                <li key={item.name} className="grid grid-cols-[1.5rem_1fr] gap-3">
                  <span className="font-mono text-xs text-muted-foreground">
                    0{index + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{item.name}</span>
                    <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                      {item.body}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}

          {step >= 5 && (
            <div className="mt-6 border border-border p-4">
              <Badge variant="outline" className={`h-7 px-3 ${tone[file.decision]}`}>
                {decisionLabel(file.decision)}
              </Badge>
              <h3 className="mt-3 font-heading text-3xl tracking-tight">{file.headline}</h3>
              <p className="mt-3 text-sm leading-6">{file.rationale}</p>
              {file.failures.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {file.failures.map((failure) => (
                    <li key={failure}>{failure}</li>
                  ))}
                </ul>
              )}
              <p className="mt-4 font-mono text-sm">
                Net {money(file.quantum.net)}
                {file.clearedNet !== null
                  ? ` · ${money(file.clearedNet)} if the carrier is recorded`
                  : ""}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {file.quantum.deductibleApplies
                  ? `Demo rule: deductible ${money(file.quantum.deductible)} applies. Demand ${money(file.quantum.demandAmount)}. ${money(file.quantum.insuredReimbursement)} of any recovery is owed back to the insured. Not legal advice.`
                  : `Demo rule: no deductible applies. Demand ${money(file.quantum.demandAmount)}. Not legal advice.`}
              </p>
              {file.filingReview && (
                <p className="mt-2 text-sm">
                  Fewer than 30 days remain before the lawsuit deadline
                  {file.statuteDeadline
                    ? ` of ${longDate(file.statuteDeadline)}`
                    : ""}
                  . Flagged for immediate filing or a tolling review.
                </p>
              )}

              {file.decision === "hold" && !factRecorded && (
                <div className="mt-4 border border-hold/40 bg-hold/10 p-4">
                  <p className="text-sm leading-6">
                    Record one sample fact. {DEMO_CARRIER} is the carrier, policy{" "}
                    {DEMO_POLICY}. The same rule runs again.
                  </p>
                  <Button
                    type="button"
                    onClick={recordCarrier}
                    className="mt-3 h-10 px-4"
                  >
                    Record the carrier
                  </Button>
                </div>
              )}

              {factRecorded && (
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">
                    Fact on the file: {overlay.adverseCarrier}, {overlay.adversePolicy}.
                  </p>
                  <Button type="button" variant="outline" onClick={clearFact}>
                    Remove the fact
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {step >= 5 && file.demand && (
        <section className="mt-6 border border-border bg-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-heading text-xl">{file.demand.title}</h2>
            <Button type="button" variant="outline" onClick={copyLetter}>
              {copied ? "Copied" : "Copy the draft"}
            </Button>
          </div>
          <div className="mt-4 space-y-4 text-sm leading-6">
            {file.demand.paragraphs.map((paragraph) => (
              <p key={paragraph} className="whitespace-pre-wrap">
                {paragraph}
              </p>
            ))}
          </div>
        </section>
      )}

      {step >= 5 && !file.demand && (
        <section className="mt-6 border border-border bg-card p-5">
          <h2 className="font-heading text-xl">No demand</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The desk will not draft a letter that overstates this file.
          </p>
        </section>
      )}

      {(step >= 5 || trust?.latest) && (
        <TrustPanel
          claimId={id}
          trust={trust}
          onChanged={(next) => {
            setTrust(next);
            if (next.caseFile) setServerFile(next.caseFile);
          }}
        />
      )}

      {step >= 5 && (
        <section className="mt-6 border border-border bg-card p-5">
          <h2 className="font-heading text-xl">Audit trail</h2>
          <ol className="mt-4 space-y-3">
            {file.audit.map((event) => (
              <li key={event.time} className="grid gap-1 sm:grid-cols-[6rem_1fr] sm:gap-4">
                <span className="font-mono text-xs text-muted-foreground">{event.time}</span>
                <span className="text-sm leading-6">{event.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{term}</dt>
      <dd className="mt-1 font-mono text-sm">{value}</dd>
    </div>
  );
}

function evidenceLine(evidence: { present: boolean; label: string }[]): string {
  const missing = evidence.filter((item) => !item.present).map((item) => item.label);
  if (missing.length === 0) return "The package the gate needs is on the file.";
  return `Still out: ${missing.join(", ")}.`;
}
