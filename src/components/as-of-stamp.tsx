import { Suspense } from "react";
import { connection } from "next/server";
import { asOfLabel, getAsOf } from "@/lib/format";

export function AsOfStamp() {
  return (
    <Suspense
      fallback={<p className="text-xs text-muted-foreground">Sample book</p>}
    >
      <AsOfStampReady />
    </Suspense>
  );
}

async function AsOfStampReady() {
  await connection();
  return (
    <p className="text-xs text-muted-foreground">
      Sample book, scored as of{" "}
      <span className="figures font-medium text-foreground">
        {asOfLabel(getAsOf())}
      </span>
    </p>
  );
}
