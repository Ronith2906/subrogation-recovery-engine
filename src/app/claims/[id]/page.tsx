import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CaseDesk } from "@/components/case-desk";
import { Shell } from "@/components/shell";
import { claims, getClaim } from "@/lib/claims";
import { runCase } from "@/lib/engine";
import { getAsOf } from "@/lib/format";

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
  const claim = getClaim(id, asOf);
  if (!claim) notFound();
  return (
    <Shell>
      <CaseDesk id={id} asOf={asOf} booked={runCase(claim, asOf)} claim={claim} />
    </Shell>
  );
}
