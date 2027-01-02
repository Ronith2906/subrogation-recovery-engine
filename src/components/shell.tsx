import type { ReactNode } from "react";
import Link from "next/link";
import { AsOfStamp } from "@/components/as-of-stamp";
import { PilotNav } from "@/components/pilot-nav";
import { pilotMode } from "@/lib/mode";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link href="/" className="flex items-center gap-3 rounded-sm">
            <span aria-hidden className="flex h-7 items-end gap-[3px]">
              <span className="block h-7 w-1.5 rounded-[1px] bg-release" />
              <span className="block h-5 w-1.5 rounded-[1px] bg-hold" />
              <span className="block h-3 w-1.5 rounded-[1px] bg-close/60" />
            </span>
            <span className="leading-tight">
              <span className="condensed block text-lg font-semibold tracking-tight">
                Recovery Desk
              </span>
              <span className="block text-xs text-muted-foreground">
                Subrogation recovery engine
              </span>
            </span>
          </Link>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <AsOfStamp />
            <PilotNav />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs leading-5 text-muted-foreground sm:px-6">
          {pilotMode()
            ? "Pilot desk rules, not any state's statute or a coverage opinion. Nothing on this desk is sent to an adverse carrier."
            : "These files are fictional. The 3-year clock, the $750 net floor and the collectability rates are desk rules for this demo, not any state's statute or a coverage opinion. Nothing on this desk is sent to an adverse carrier."}
        </p>
      </footer>
    </div>
  );
}
