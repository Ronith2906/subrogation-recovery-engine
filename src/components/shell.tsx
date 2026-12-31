import type { ReactNode } from "react";
import Link from "next/link";
import { AS_OF_LABEL } from "@/lib/format";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link href="/" className="group flex items-center gap-3">
            <span
              aria-hidden
              className="grid size-9 place-items-center bg-primary text-primary-foreground"
            >
              <span className="block h-3 w-3 border-2 border-primary-foreground" />
            </span>
            <span>
              <span className="block font-heading text-lg leading-none tracking-tight">
                Recovery Desk
              </span>
              <span className="mt-1 block text-xs tracking-wide text-muted-foreground uppercase">
                Subrogation Recovery Engine
              </span>
            </span>
          </Link>
          <p className="font-mono text-xs text-muted-foreground">
            Sample book · As of {AS_OF_LABEL}
          </p>
        </div>
        <div className="h-1 bg-primary" />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs leading-5 text-muted-foreground sm:px-6">
          Fictional files. The 3-year clock, the $750 net floor, and the
          collectability rates are desk rules for this demo. They are not the
          statute of any state, not a coverage opinion, and nothing on this
          desk is sent to an adverse carrier.
        </p>
      </footer>
    </div>
  );
}
