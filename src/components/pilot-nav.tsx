"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface Me {
  mode: string;
  user: { name: string; role: string; email: string } | null;
}

export function PilotNav() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((response) => response.json())
      .then((body: Me) => setMe(body))
      .catch(() => undefined);
  }, []);

  if (!me || me.mode !== "pilot") return null;

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <nav className="flex flex-wrap items-center gap-3 text-sm">
      {me.user ? (
        <>
          <Link href="/import" className="text-muted-foreground hover:text-foreground">
            Import
          </Link>
          {me.user.role === "admin" && (
            <Link href="/admin" className="text-muted-foreground hover:text-foreground">
              People
            </Link>
          )}
          <span className="text-muted-foreground">
            {me.user.name} · {me.user.role}
          </span>
          <button type="button" onClick={() => void signOut()} className="text-muted-foreground hover:text-foreground">
            Sign out
          </button>
        </>
      ) : (
        <Link href="/login" className="text-muted-foreground hover:text-foreground">
          Sign in
        </Link>
      )}
    </nav>
  );
}
