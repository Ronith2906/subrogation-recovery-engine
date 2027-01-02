import Link from "next/link";
import { Shell } from "@/components/shell";
import {
  decisionInk,
  decisionMeaning,
  decisionRail,
} from "@/components/decision-style";
import { decisionLabel, money, score } from "@/lib/format";
import type { CaseFile, Decision } from "@/lib/types";

type Summary = {
  paid: number;
  readyNet: number;
  readyCount: number;
  holdCount: number;
  clearedNet: number;
  closedCount: number;
  closedPaid: number;
};

const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

function countWord(n: number): string {
  return words[n] ?? String(n);
}

function files(n: number): string {
  return n === 1 ? "file" : "files";
}

function headline(total: number, ready: number): string {
  const lead = `${countWord(total)} paid ${files(total)}.`;
  if (ready === 0) return `${lead} None can be mailed today.`;
  if (ready === total) return `${lead} Every one can still be mailed.`;
  return `${lead} ${countWord(ready)} of them can still be mailed.`;
}

export function Book({
  files: book,
  summary,
  pilot = false,
}: {
  files: CaseFile[];
  summary: Summary;
  pilot?: boolean;
}) {
  const paidBy = (decision: Decision) =>
    book
      .filter((file) => file.decision === decision)
      .reduce((sum, file) => sum + file.claim.paidIndemnity, 0);

  const segments: { decision: Decision; paid: number; count: number; figure: string; detail: string }[] = [
    {
      decision: "release",
      paid: paidBy("release"),
      count: summary.readyCount,
      figure: money(summary.readyNet),
      detail: `net across ${summary.readyCount} ${files(summary.readyCount)} that clear the rule`,
    },
    {
      decision: "hold",
      paid: paidBy("hold"),
      count: summary.holdCount,
      figure: money(summary.clearedNet),
      detail: `net if the carrier is recorded on ${summary.holdCount} ${files(summary.holdCount)}`,
    },
    {
      decision: "close",
      paid: paidBy("close"),
      count: summary.closedCount,
      figure: money(summary.closedPaid),
      detail: `paid on ${summary.closedCount} ${files(summary.closedCount)} the desk will not chase`,
    },
  ];

  return (
    <Shell>
      <section className="max-w-3xl">
        <h1 className="condensed text-4xl leading-[1.02] font-semibold tracking-tight text-balance sm:text-6xl">
          {headline(book.length, summary.readyCount)}
        </h1>
        <p className="mt-4 max-w-[62ch] text-base leading-7 text-muted-foreground">
          Carriers don&apos;t lose subrogation dollars because the law is
          murky. They lose them because a paid file needs another afternoon,
          and the afternoon never comes. This desk does that afternoon: it
          prices the pursuit, drafts the demand, and refuses the files that
          should stay closed.
        </p>
      </section>

      <section aria-labelledby="book-split" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="book-split" className="text-sm font-medium">
            Where the {money(summary.paid)} of paid indemnity stands
          </h2>
          <p className="text-xs text-muted-foreground">Bar width is paid indemnity</p>
        </div>
        <div
          className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-muted"
          role="img"
          aria-label={segments
            .map((segment) => `${decisionMeaning[segment.decision]}: ${money(segment.paid)} paid`)
            .join(". ")}
        >
          {segments
            .filter((segment) => segment.paid > 0)
            .map((segment) => (
              <span
                key={segment.decision}
                className={`block h-full ${decisionRail[segment.decision]} border-r-2 border-background last:border-r-0`}
                style={{ width: `${summary.paid > 0 ? (segment.paid / summary.paid) * 100 : 0}%` }}
              />
            ))}
        </div>
        <dl className="mt-5 grid gap-6 sm:grid-cols-3">
          {segments.map((segment) => (
            <div key={segment.decision} className="border-l-2 border-border pl-4">
              <dt className={`text-sm font-medium ${decisionInk[segment.decision]}`}>
                {decisionMeaning[segment.decision]}
              </dt>
              <dd className="figures condensed mt-1 text-3xl font-semibold tracking-tight">
                {segment.figure}
              </dd>
              <dd className="mt-1 text-xs leading-5 text-muted-foreground">{segment.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      {!pilot && (
      <details className="group mt-10 rounded-md border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">
          Walk this book in three minutes
        </summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
          <li>Stay here. The ready dollars are what an examiner could mail today.</li>
          <li>Open CLM-18442 and build the case. Read the demand. It has not been sent.</li>
          <li>Open CLM-19007. The desk holds it. Record the carrier and watch the gate flip.</li>
          <li>
            Open CLM-17690. The desk closes a pipe burst with no one to pursue.
            That refusal is the product.
          </li>
        </ol>
      </details>
      )}

      <div className="mt-10 flex items-end justify-between gap-4 border-b border-border pb-3">
        <h2 className="condensed text-2xl font-semibold tracking-tight">The files</h2>
        <p className="text-xs text-muted-foreground">Open a file to build its case</p>
      </div>

      {book.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          The book is empty. Add a paid file and the desk will score it.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {book.map((file) => (
            <li key={file.claim.id}>
              <Link
                href={`/claims/${file.claim.id}`}
                className="group relative grid gap-2 py-4 pl-5 transition-colors hover:bg-card sm:grid-cols-[8.5rem_1fr_13rem] sm:items-center sm:gap-6"
              >
                <span
                  aria-hidden
                  className={`absolute top-4 bottom-4 left-0 w-1 rounded-full ${decisionRail[file.decision]}`}
                />
                <div>
                  <p className="figures text-sm font-medium">{file.claim.id}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{file.claim.line}</p>
                </div>
                <div>
                  <p className="font-medium underline-offset-4 group-hover:underline">
                    {file.claim.insured}
                  </p>
                  <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{file.claim.scene}</p>
                  {(file.filingReview || file.urgent) && (
                    <p className="mt-1 text-xs font-medium text-hold">
                      {file.filingReview ? "File suit or toll now" : "Mail the demand this week"}
                    </p>
                  )}
                </div>
                <div className="sm:text-right">
                  <p className={`text-sm font-medium ${decisionInk[file.decision]}`}>
                    {decisionLabel(file.decision)}
                  </p>
                  <p className="figures mt-0.5 text-base font-medium">
                    {file.decision === "close"
                      ? money(file.claim.paidIndemnity)
                      : money(file.decision === "hold" ? (file.clearedNet ?? 0) : file.quantum.net)}
                  </p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {file.decision === "close"
                      ? "paid, not pursued"
                      : file.decision === "hold"
                        ? `net if the fact lands, liability ${score(file.liabilityScore)}`
                        : "net if pursued"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="mt-10 rounded-md border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">
          The desk rule, in the open
        </summary>
        <div className="mt-3 max-w-[72ch] space-y-3 text-sm leading-6 text-muted-foreground">
          <p>A file is released only when every line below is true.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Liability is at least 0.80, capped at 0.96.</li>
            <li>Collectability is at least 0.80. A named carrier is 0.92. A name with no carrier is 0.55. No one named is 0.08.</li>
            <li>Net recovery is at least $750 after a pursuit cost of $350 plus 4% of indemnity.</li>
            <li>An adverse party is named. A demand is never addressed to an unknown party.</li>
            <li>Proof of payment is on the file, and so is the evidence behind each liability signal that scored.</li>
            <li>The date of loss is a real calendar day that is not after the desk clock. The clock defaults to today. Inside 60 days, a released file is marked mail-this-week. Inside 30 days, it is flagged for immediate filing or a tolling review.</li>
          </ul>
          <p>
            If the only thing standing between a file and that rule is the
            adverse carrier, the desk holds it and says so. Missing proof,
            missing signal evidence, or a bad date of loss also holds the
            file. Every other miss closes it. Paid loss-adjustment expense is
            recorded and is not demanded. Demo rule: when a deductible
            applies, the demand includes it and notes the reimbursement owed
            to the insured. These figures are desk rules, not legal advice.
          </p>
        </div>
      </details>
    </Shell>
  );
}
