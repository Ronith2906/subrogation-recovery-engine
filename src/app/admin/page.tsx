import { Suspense } from "react";
import { redirect } from "next/navigation";
import { listUsers } from "@/auth/accounts";
import { AdminUsers } from "@/components/admin-users";
import { Shell } from "@/components/shell";
import { getDatabase } from "@/db/sqlite";
import { pilotMode } from "@/lib/mode";
import { pilotUserFromCookies } from "@/pilot/context";
import { TrustRefusal } from "@/trust/types";

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <p className="text-sm text-muted-foreground">Opening the roster…</p>
        </Shell>
      }
    >
      <AdminReady />
    </Suspense>
  );
}

async function AdminReady() {
  if (!pilotMode()) redirect("/");
  let users: ReturnType<typeof listUsers> = [];
  try {
    const user = await pilotUserFromCookies();
    if (user.role !== "admin") redirect("/");
    users = listUsers(getDatabase(), user.orgId);
  } catch (error) {
    if (error instanceof TrustRefusal && error.status === 401) redirect("/login");
    throw error;
  }
  return (
    <Shell>
      <h1 className="condensed text-4xl font-semibold tracking-tight">People on this desk</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        Examiners build cases. Reviewers approve them. An admin can do both and
        can add people. Nobody can approve a case they built.
      </p>
      <AdminUsers initialUsers={users} />
    </Shell>
  );
}
