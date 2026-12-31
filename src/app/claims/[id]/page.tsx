import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CaseDesk } from "@/components/case-desk";
import { Shell } from "@/components/shell";
import { claims, getClaim } from "@/lib/claims";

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
  if (!getClaim(id)) notFound();
  return <CaseDesk id={id} />;
}
