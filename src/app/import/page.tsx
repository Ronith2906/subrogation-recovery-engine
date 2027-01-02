import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ImportForm } from "@/components/import-form";
import { Shell } from "@/components/shell";
import { pilotMode } from "@/lib/mode";
import { pilotUserFromCookies } from "@/pilot/context";
import { TrustRefusal } from "@/trust/types";

export default function ImportPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <p className="text-sm text-muted-foreground">Opening import…</p>
        </Shell>
      }
    >
      <ImportReady />
    </Suspense>
  );
}

async function ImportReady() {
  if (!pilotMode()) redirect("/");
  try {
    const user = await pilotUserFromCookies();
    if (user.role === "reviewer") redirect("/");
  } catch (error) {
    if (error instanceof TrustRefusal && error.status === 401) redirect("/login");
    throw error;
  }
  return (
    <Shell>
      <h1 className="condensed text-4xl font-semibold tracking-tight">Import claims</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        Upload a JSON or CSV book and the PDF or image files that support each
        claim. The desk validates every row before it writes anything. The
        format is in the README.
      </p>
      <ImportForm />
    </Shell>
  );
}
