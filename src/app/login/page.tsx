import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Shell } from "@/components/shell";
import { userFromSession } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { sessionTokenFromCookies } from "@/pilot/context";
import { pilotMode } from "@/lib/mode";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <p className="text-sm text-muted-foreground">Opening sign-in…</p>
        </Shell>
      }
    >
      <LoginReady />
    </Suspense>
  );
}

async function LoginReady() {
  if (!pilotMode()) redirect("/");
  const user = userFromSession(getDatabase(), await sessionTokenFromCookies());
  if (user) redirect("/");
  return (
    <Shell>
      <h1 className="condensed text-4xl font-semibold tracking-tight">Sign in to the desk</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
        Pilot mode keeps each carrier&apos;s claims, documents, and evidence log
        in its own organization. Demo tokens are not accepted here.
      </p>
      <LoginForm />
    </Shell>
  );
}
