import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Book } from "@/components/book";
import { Shell } from "@/components/shell";
import { getDatabase } from "@/db/sqlite";
import { listClaims } from "@/lib/book";
import { claimsForClock } from "@/lib/claims";
import { orderCases, runCase, summarize } from "@/lib/engine";
import { getAsOf } from "@/lib/format";
import { pilotMode } from "@/lib/mode";
import { pilotUserFromCookies } from "@/pilot/context";
import { TrustRefusal } from "@/trust/types";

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
  let claims = claimsForClock(asOf);
  if (pilotMode()) {
    try {
      const user = await pilotUserFromCookies();
      claims = listClaims(asOf, user.orgId, getDatabase());
    } catch (error) {
      if (error instanceof TrustRefusal && error.status === 401) redirect("/login");
      throw error;
    }
  }
  const files = orderCases(claims.map((claim) => runCase(claim, asOf)));
  return <Book files={files} summary={summarize(files)} pilot={pilotMode()} />;
}
