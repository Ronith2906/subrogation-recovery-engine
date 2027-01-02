"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { decisionInk, decisionRail } from "@/components/decision-style";
import { LetterPanel } from "@/components/letter-panel";
import { TrustPanel } from "@/components/trust-panel";
import { DEMO_CARRIER, DEMO_POLICY } from "@/lib/claims";
import { decisionLabel, longDate, money, score } from "@/lib/format";
import type { CaseFile, Claim, FactOverlay } from "@/lib/types";
import type { ClaimTrustView } from "@/trust/types";
import { trustCall } from "@/lib/browser-log";

const decisionBorder: Record<"release" | "hold" | "close", string> = {
  release: "border-release/40",
  hold: "border-hold/40",
  close: "border-border",
};

export function CaseDesk({
  id,
  asOf,
  booked,
  claim: base,
  pilot = false,
  documents = [],
}: {
  id: string;
  asOf: string;
  booked: CaseFile;
  claim: Claim;
  pilot?: boolean;
  documents?: { filename: string }[];
}) {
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
    trustCall<ClaimTrustView>(`/api/trust/claims/${id}`, {})
      .then(({ ok, body }) => {
        if (!cancelled && ok && body.claimId === id) setTrust(body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!built || runId === 0) return;
    const timers: number[] = [];
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      timers.push(window.setTimeout(() => setStep(5), 0));
      return () => timers.forEach((timer) => window.clearTimeout(timer));
    }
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
      const { ok, body } = await trustCall<{
        caseFile?: CaseFile;
        trust?: ClaimTrustView;
      }>(
        `/api/trust/claims/${id}/decide`,
        { overlay: nextOverlay },
        pilot ? {} : { authorization: "Bearer demo-examiner" },
      );
      if (!ok || !body.caseFile || !body.trust) {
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

  const done = step >= 5;
  const latestRecord =
    trust?.latest && trust.latest.decision === file.decision ? trust.latest : null;
  const verdictLine =
    file.decision === "release" && latestRecord?.requiresSignOff && latestRecord.signOffStatus === "pending"
      ? "A reviewer has to sign off first. Then an examiner may send."
      : file.decision === "release" && latestRecord?.signOffStatus === "rejected"
        ? "The reviewer rejected this release. Nothing goes out."
        : withoutLabel(file.headline, decisionLabel(file.decision));

  return (
    <>
      <Link
        href="/"
        className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Back to the book
      </Link>

      <header className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            <span className="figures font-medium text-foreground">{claim.id}</span>
            <span className="mx-2 text-border" aria-hidden>
              /
            </span>
            {claim.line} claim
          </p>
          <h1 className="condensed mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">
            {claim.insured}
          </h1>
          <p className="mt-2 max-w-[64ch] leading-7 text-muted-foreground">{claim.scene}</p>
        </div>
        <p className="text-sm text-muted-foreground sm:text-right">
          The book scored this file
          <span className={`block text-base font-semibold ${decisionInk[booked.decision]}`}>
            {decisionLabel(booked.decision)}
          </span>
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <section aria-labelledby="the-file" className="rounded-md border border-border bg-card p-5">
          <h2 id="the-file" className="condensed text-xl font-semibold tracking-tight">
            The file
          </h2>
          <p className="mt-3 max-w-[68ch] text-sm leading-6">{claim.notes}</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-sm">
            <Fact term="Indemnity paid" value={money(claim.paidIndemnity)} />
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
                  ? "Held on the date of loss"
                  : file.expired
                    ? "Already run"
                    : `${file.statuteDays} days left`
              }
            />
            <Fact term="Adverse party" value={claim.adverseName ?? "None named"} />
            <Fact term="Adverse carrier" value={claim.adverseCarrier ?? "Not on file"} />
          </dl>
          {documents.length > 0 && (
            <>
              <h3 className="mt-5 border-t border-border pt-4 text-sm font-medium">
                Uploaded documents
              </h3>
              <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                {documents.map((document) => (
                  <li key={document.filename}>{document.filename}</li>
                ))}
              </ul>
            </>
          )}
          <h3 className="mt-5 border-t border-border pt-4 text-sm font-medium">
            Evidence on the file
          </h3>
          <ul className="mt-3 space-y-3">
            {file.evidence.map((item) => (
              <li key={item.label} className="grid grid-cols-[1.25rem_1fr] gap-2 text-sm">
                {item.present ? (
                  <Check aria-hidden className="mt-0.5 size-4 text-release" />
                ) : (
                  <Minus aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
                )}
                <span>
                  <span className={item.present ? "font-medium" : "text-muted-foreground"}>
                    {item.label}
                    <span className="sr-only">{item.present ? ", on the file" : ", missing"}</span>
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {item.quote ? `\u201c${item.quote}\u201d` : item.note}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="the-desk" className="rounded-md border border-border bg-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="the-desk" className="condensed text-xl font-semibold tracking-tight">
              The desk
            </h2>
            <Button type="button" onClick={() => void play()} size="lg" className="h-10 px-4">
              {built ? "Build the case again" : "Build the case"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Scored on the server against the desk clock, {longDate(asOf)}.
          </p>
          {deskError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {deskError} Try building the case again.
            </p>
          )}

          {!built ? (
            <p className="mt-6 max-w-[60ch] text-sm leading-6 text-muted-foreground">
              Build the case to walk it through intake, liability, quantum and
              evidence, then the gate that decides whether a demand can go out.
            </p>
          ) : step === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
              Reading the file&hellip;
            </p>
          ) : (
            <ol className="mt-5 space-y-4" aria-live="polite">
              {steps.slice(0, step).map((item, index) => (
                <li key={item.name} className="grid grid-cols-[1.75rem_1fr] gap-3">
                  <span
                    aria-hidden
                    className="figures grid size-6 place-items-center rounded-full border border-border text-xs text-muted-foreground"
                  >
                    {index + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{item.name}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-muted-foreground">
                      {item.body}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {done && (
        <section
          aria-labelledby="verdict"
          className={`mt-6 overflow-hidden rounded-md border bg-card ${decisionBorder[file.decision]}`}
        >
          <div className={`h-1.5 ${decisionRail[file.decision]}`} aria-hidden />
          <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div>
              <p
                id="verdict"
                className={`condensed text-5xl leading-none font-bold tracking-tight sm:text-6xl ${decisionInk[file.decision]}`}
              >
                {decisionLabel(file.decision)}
              </p>
              <h3 className="mt-3 text-xl leading-snug font-semibold text-balance">
                {verdictLine}
              </h3>
              <p className="mt-3 max-w-[68ch] text-sm leading-6">{file.rationale}</p>
              {file.failures.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
                  {file.failures.map((failure) => (
                    <li key={failure}>{failure}</li>
                  ))}
                </ul>
              )}
              {file.filingReview && (
                <p className="mt-4 rounded-md border border-hold/40 bg-hold/10 px-3 py-2 text-sm">
                  Fewer than 30 days remain before the lawsuit deadline
                  {file.statuteDeadline
                    ? ` of ${longDate(file.statuteDeadline)}`
                    : ""}
                  . Flagged for immediate filing or a tolling review.
                </p>
              )}
            </div>
            <dl className="grid content-start gap-4 border-t border-border pt-4 text-sm lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div>
                <dt className="text-muted-foreground">Net recovery</dt>
                <dd className="figures condensed text-3xl font-semibold tracking-tight">
                  {money(file.quantum.net)}
                </dd>
                {file.clearedNet !== null && (
                  <dd className="text-xs text-muted-foreground">
                    {money(file.clearedNet)} once the carrier is recorded
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-muted-foreground">Demand amount</dt>
                <dd className="figures font-medium">{money(file.quantum.demandAmount)}</dd>
                <dd className="mt-1 text-xs leading-5 text-muted-foreground">
                  {file.quantum.deductibleApplies
                    ? `Includes the ${money(file.quantum.deductible)} deductible. ${money(file.quantum.insuredReimbursement)} of any recovery is owed back to the insured. Demo rule, not legal advice.`
                    : "No deductible applies. Demo rule, not legal advice."}
                </dd>
              </div>
            </dl>
          </div>

          {file.decision === "hold" && !factRecorded && (
            <div className="flex flex-col gap-3 border-t border-border bg-hold/5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="max-w-[64ch] text-sm leading-6">
                One fact holds this file. Record {DEMO_CARRIER} as the carrier,
                policy {DEMO_POLICY}, and the same rule runs again.
              </p>
              <Button type="button" onClick={recordCarrier} className="h-10 shrink-0 px-4">
                Record the carrier
              </Button>
            </div>
          )}

          {factRecorded && (
            <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-sm">
                Recorded on the file: {overlay.adverseCarrier}, policy {overlay.adversePolicy}.
              </p>
              <Button type="button" variant="outline" onClick={clearFact} className="shrink-0">
                Remove the fact
              </Button>
            </div>
          )}
        </section>
      )}

      {done && file.demand && (
        <section aria-labelledby="demand" className="mt-6 rounded-md border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 id="demand" className="condensed text-xl font-semibold tracking-tight">
                {file.demand.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Draft only. Nothing has been sent to the adverse carrier.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={copyLetter} className="shrink-0">
              {copied ? (
                <>
                  <Check aria-hidden /> Copied
                </>
              ) : (
                <>
                  <Copy aria-hidden /> Copy the draft
                </>
              )}
            </Button>
          </div>
          <div className="max-w-[70ch] space-y-4 px-5 py-6 text-[15px] leading-7 sm:px-8">
            {file.demand.paragraphs.map((paragraph) => (
              <p key={paragraph} className="whitespace-pre-wrap">
                {paragraph}
              </p>
            ))}
          </div>
        </section>
      )}

      {done && !file.demand && (
        <section className="mt-6 rounded-md border border-border bg-card p-5">
          <h2 className="condensed text-xl font-semibold tracking-tight">No demand drafted</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            The desk won&apos;t draft a letter that overstates this file.
          </p>
        </section>
      )}

      {(done || trust?.latest) && (
        <TrustPanel
          claimId={id}
          trust={trust}
          pilot={pilot}
          onChanged={(next) => {
            setTrust(next);
            if (next.caseFile) setServerFile(next.caseFile);
          }}
        />
      )}

      {pilot && (
        <LetterPanel
          claimId={id}
          ready={Boolean(
            trust?.latest &&
              trust.latest.decision === "release" &&
              trust.latest.final &&
              trust.latest.signOffStatus !== "rejected",
          )}
        />
      )}

      {done && (
        <details className="mt-6 rounded-md border border-border bg-card px-5 py-4">
          <summary className="cursor-pointer text-sm font-medium">
            Audit trail for this run ({file.audit.length} entries)
          </summary>
          <ol className="mt-4 space-y-3">
            {file.audit.map((event) => (
              <li key={event.time} className="grid gap-1 sm:grid-cols-[6rem_1fr] sm:gap-4">
                <span className="figures text-xs text-muted-foreground">{event.time}</span>
                <span className="text-sm leading-6">{event.text}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="figures mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

/** The verdict block already shows the decision word, so drop it from the headline. */
function withoutLabel(headline: string, label: string): string {
  const prefix = `${label}. `;
  return headline.startsWith(prefix) ? headline.slice(prefix.length) : headline;
}

function evidenceLine(evidence: { present: boolean; label: string }[]): string {
  const missing = evidence.filter((item) => !item.present).map((item) => item.label);
  if (missing.length === 0) return "The package the gate needs is on the file.";
  return `Still out: ${missing.join(", ")}.`;
}
