"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function AdminUsers({ initialUsers }: { initialUsers: UserRow[] }) {
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/admin/users");
    const body = (await response.json()) as { users?: UserRow[]; error?: string };
    if (!response.ok) {
      setError(body.error ?? "Could not load users.");
      return;
    }
    setUsers(body.users ?? []);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        role: form.get("role"),
        password: form.get("password"),
      }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(body.error ?? "Could not add that person.");
      return;
    }
    formEl.reset();
    await refresh();
  }

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-2">
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {users.map((user) => (
          <li key={user.id} className="px-4 py-3 text-sm">
            <p className="font-medium">{user.name}</p>
            <p className="text-muted-foreground">
              {user.email} · {user.role}
            </p>
          </li>
        ))}
      </ul>
      <form onSubmit={(event) => void submit(event)} className="space-y-3">
        <label className="block text-sm font-medium">
          Name
          <input name="name" required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          Role
          <select name="role" className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal">
            <option value="examiner">Examiner</option>
            <option value="reviewer">Reviewer / approver</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Temporary password
          <input name="password" type="password" minLength={10} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-10 px-4">
          Add person
        </Button>
      </form>
    </div>
  );
}
