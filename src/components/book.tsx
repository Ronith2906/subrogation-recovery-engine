import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Shell } from "@/components/shell";
import { decisionLabel, money, score } from "@/lib/format";
import type { CaseFile } from "@/lib/types";

type Summary = {
  paid: number;
  readyNet: number;
  readyCount: number;
  holdCount: number;
  clearedNet: number;
  closedCount: number;
  closedPaid: number;
};

const tone: Record<CaseFile["decision"], string> = {
  release: "border-release/40 bg-release/10 text-release",
  hold: "border-hold/40 bg-hold/10 text-hold",
  close: "border-close/30 bg-close/10 text-close",
};

export function Book({ files, summary }: { files: CaseFile[]; summary: Summary }) {
  return (
    <Shell>
      <section className="max-w-3xl">
        <p className="text-xs tracking-[0.18em] text-primary uppercase">
          The book
        </p>
        <h1 className="mt-3 font-heading text-4xl leading-[1.05] tracking-tight sm:text-5xl">
          Six paid files. Three of them can still be mailed.
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
          Carriers do not lose subrogation dollars because the law is murky.
          They lose them because a paid file needs another afternoon, and the
          afternoon never comes. This desk does that afternoon. It prices the
          pursuit, and it refuses the files that should stay closed.
        </p>
      </section>

      <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure label="Indemnity paid" value={money(summary.paid)} detail="Across the six files" />
        <Figure
          label="Ready to demand"
          value={money(summary.readyNet)}
          detail={`${summary.readyCount} files clear the rule`}
          emphasis
        />
        <Figure
          label="One fact away"
          value={money(summary.clearedNet)}
          detail={`${summary.holdCount} file, held for the carrier`}
        />
        <Figure
          label="Left closed"
          value={money(summary.closedPaid)}
          detail={`${summary.closedCount} files we will not chase`}
        />
      </section>

      <details className="mt-6 border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">
          Walk this book in three minutes
        </summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
          <li>Stay here. The ready dollars are what an examiner could mail today.</li>
          <li>
            Open CLM-18442. Build the case. Read the demand. It has not been sent.
          </li>
          <li>
            Open CLM-19007. The desk holds it. Record the carrier and watch the
            gate flip.
          </li>
          <li>
            Open CLM-17690. The desk closes a pipe burst with no one to pursue.
            That refusal is the product.
          </li>
        </ol>
      </details>

      <div className="mt-10 flex items-end justify-between gap-4">
        <h2 className="font-heading text-2xl tracking-tight">The files</h2>
        <p className="text-xs text-muted-foreground">Open one. Then build it.</p>
      </div>
      <Separator className="mt-3" />

      {files.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          The book is empty. There is nothing for the desk to read.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {files.map((file) => (
            <li key={file.claim.id}>
              <Link
                href={`/claims/${file.claim.id}`}
                className="group grid gap-3 py-4 sm:grid-cols-[9rem_1fr_auto] sm:items-center"
              >
                <div>
                  <p className="font-mono text-sm">{file.claim.id}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {file.claim.line}
                    {file.filingReview
                      ? " · File or toll now"
                      : file.urgent
                        ? " · Mail this week"
                        : ""}
                  </p>
                </div>
                <div>
                  <p className="font-medium group-hover:text-primary">
                    {file.claim.insured}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{file.claim.scene}</p>
                </div>
                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <Badge variant="outline" className={tone[file.decision]}>
                    {decisionLabel(file.decision)}
                  </Badge>
                  <p className="text-right font-mono text-sm">
                    {file.decision === "close"
                      ? money(file.claim.paidIndemnity)
                      : money(file.decision === "hold" ? (file.clearedNet ?? 0) : file.quantum.net)}
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {file.decision === "close"
                        ? "paid, not pursued"
                        : file.decision === "hold"
                          ? `net if the fact lands · liability ${score(file.liabilityScore)}`
                          : "net if pursued"}
                    </span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="mt-8 border border-border bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">
          The desk rule, in the open
        </summary>
        <div className="mt-3 space-y-3 text-sm leading-6 text-muted-foreground">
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

function Figure({
  label,
  value,
  detail,
  emphasis = false,
}: {
  label: string;
  value: string;
  detail: string;
  emphasis?: boolean;
}) {
  return (
    <div className={`border px-4 py-4 ${emphasis ? "border-primary bg-card" : "border-border bg-card"}`}>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-2 font-mono text-2xl tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}
