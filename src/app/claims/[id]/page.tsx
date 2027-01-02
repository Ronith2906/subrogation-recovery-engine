import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { CaseDesk } from "@/components/case-desk";
import { Shell } from "@/components/shell";
import { getDatabase } from "@/db/sqlite";
import { loadClaim } from "@/lib/book";
import { claims, getClaim } from "@/lib/claims";
import { runCase } from "@/lib/engine";
import { getAsOf } from "@/lib/format";
import { pilotMode } from "@/lib/mode";
import { listDocuments } from "@/pilot/documents";
import { pilotUserFromCookies } from "@/pilot/context";
import { TrustRefusal } from "@/trust/types";

export function generateStaticParams() {
  return claims.map((claim) => ({ id: claim.id }));
}

export default function ClaimPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Shell>
          <p className="text-sm text-muted-foreground">Opening the file…</p>
        </Shell>
      }
    >
      <ClaimFile params={params} />
    </Suspense>
  );
}

async function ClaimFile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const asOf = getAsOf();
  let claim = getClaim(id, asOf);
  let documents: { filename: string }[] = [];
  let pilot = false;
  if (pilotMode()) {
    pilot = true;
    try {
      const user = await pilotUserFromCookies();
      const db = getDatabase();
      claim = loadClaim(id, asOf, user.orgId, db);
      documents = listDocuments(db, user.orgId, id);
    } catch (error) {
      if (error instanceof TrustRefusal && error.status === 401) redirect("/login");
      throw error;
    }
  }
  if (!claim) notFound();
  return (
    <Shell>
      <CaseDesk
        id={id}
        asOf={asOf}
        booked={runCase(claim, asOf)}
        claim={claim}
        pilot={pilot}
        documents={documents}
      />
    </Shell>
  );
}
