import { Suspense } from "react";
import { connection } from "next/server";
import { Book } from "@/components/book";
import { Shell } from "@/components/shell";
import { claimsForClock } from "@/lib/claims";
import { orderCases, runCase, summarize } from "@/lib/engine";
import { getAsOf } from "@/lib/format";

export default function Home() {
  return (
    <Suspense
      fallback={
        <Shell>
          <p className="text-sm text-muted-foreground">Opening the book…</p>
        </Shell>
      }
    >
      <BookAtClock />
    </Suspense>
  );
}

async function BookAtClock() {
  await connection();
  const asOf = getAsOf();
  const files = orderCases(claimsForClock(asOf).map((claim) => runCase(claim, asOf)));
  return <Book files={files} summary={summarize(files)} />;
}
