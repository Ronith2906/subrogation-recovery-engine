import { Suspense } from "react";
import { connection } from "next/server";
import { asOfLabel, getAsOf } from "@/lib/format";

export function AsOfStamp() {
  return (
    <Suspense
      fallback={
        <p className="font-mono text-xs text-muted-foreground">Sample book</p>
      }
    >
      <AsOfStampReady />
    </Suspense>
  );
}

async function AsOfStampReady() {
  await connection();
  return (
    <p className="font-mono text-xs text-muted-foreground">
      Sample book · As of {asOfLabel(getAsOf())}
    </p>
  );
}
