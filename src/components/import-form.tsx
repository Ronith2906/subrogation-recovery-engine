"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

interface Issue {
  row: number | null;
  claimId: string | null;
  field: string | null;
  message: string;
}

export function ImportForm() {
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setIssues([]);
    setDone(null);
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    try {
      const response = await fetch("/api/import", { method: "POST", body: form });
      const body = (await response.json()) as {
        error?: string;
        issues?: Issue[];
        imported?: string[];
      };
      if (!response.ok) {
        setError(body.error ?? "Import failed.");
        setIssues(body.issues ?? []);
        return;
      }
      setDone(`Imported ${body.imported?.length ?? 0} claims.`);
      formEl.reset();
    } catch {
      setError("Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-6 max-w-xl space-y-4">
      <label className="block text-sm font-medium">
        Claims file (JSON or CSV)
        <input
          className="mt-1 block w-full text-sm font-normal"
          type="file"
          name="claims"
          accept=".json,.csv,application/json,text/csv"
          required
        />
      </label>
      <label className="block text-sm font-medium">
        Supporting documents
        <input
          className="mt-1 block w-full text-sm font-normal"
          type="file"
          name="documents"
          accept=".pdf,image/jpeg,image/png,image/webp,image/gif"
          multiple
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          Name each file CLAIMID__original-name.pdf, for example CLM-1001__police-report.pdf.
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {issues.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-destructive">
          {issues.map((issue, index) => (
            <li key={`${issue.message}-${index}`}>
              {issue.row ? `Row ${issue.row}: ` : ""}
              {issue.claimId ? `${issue.claimId}: ` : ""}
              {issue.message}
            </li>
          ))}
        </ul>
      )}
      {done && <p className="text-sm text-release">{done}</p>}
      <Button type="submit" disabled={busy} className="h-10 px-4">
        Import claims
      </Button>
    </form>
  );
}
