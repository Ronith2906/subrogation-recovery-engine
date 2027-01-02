"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface Letter {
  state: string;
  demandAmount: string;
  paidAmount: string;
}

const NEXT: Record<string, { to: string; label: string }[]> = {
  approved: [
    { to: "sent", label: "Record as sent" },
    { to: "closed", label: "Close" },
  ],
  sent: [
    { to: "response_received", label: "Record a response" },
    { to: "escalated", label: "Escalate to arbitration" },
    { to: "closed", label: "Close" },
  ],
  response_received: [
    { to: "payment_partial", label: "Record a partial payment" },
    { to: "payment_full", label: "Record full payment" },
    { to: "escalated", label: "Escalate to arbitration" },
    { to: "closed", label: "Close" },
  ],
  payment_partial: [
    { to: "payment_partial", label: "Record another partial payment" },
    { to: "payment_full", label: "Record full payment" },
    { to: "escalated", label: "Escalate to arbitration" },
    { to: "closed", label: "Close" },
  ],
  payment_full: [{ to: "closed", label: "Close" }],
  escalated: [
    { to: "payment_partial", label: "Record a partial payment" },
    { to: "payment_full", label: "Record full payment" },
    { to: "closed", label: "Close" },
  ],
};

export function LetterPanel({ claimId, ready }: { claimId: string; ready: boolean }) {
  const [letter, setLetter] = useState<Letter | null>(null);
  const [note, setNote] = useState("Recorded on the desk. Nothing was mailed from this screen.");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    fetch(`/api/letters/${claimId}`)
      .then((response) => response.json())
      .then((body: { letter?: Letter | null }) => setLetter(body.letter ?? { state: "approved", demandAmount: "", paidAmount: "0.00" }))
      .catch(() => undefined);
  }, [claimId, ready]);

  if (!ready) return null;

  async function move(to: string) {
    setError(null);
    const response = await fetch(`/api/letters/${claimId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to, note, amount }),
    });
    const body = (await response.json()) as { letter?: Letter; error?: string };
    if (!response.ok || !body.letter) {
      setError(body.error ?? "Could not record that transition.");
      return;
    }
    setLetter(body.letter);
  }

  const state = letter?.state ?? "approved";
  const actions = NEXT[state] ?? [];

  return (
    <section className="mt-6 rounded-md border border-border bg-card p-5">
      <h2 className="condensed text-xl font-semibold tracking-tight">Demand letter</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        The desk never sends mail. Record what happened after an examiner sent
        the approved demand. Current state: <span className="font-medium text-foreground">{state.replaceAll("_", " ")}</span>
        {letter?.paidAmount ? `. Paid so far ${letter.paidAmount}.` : "."}
      </p>
      <label className="mt-4 block text-sm font-medium">
        Note
        <textarea
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <label className="mt-3 block text-sm font-medium">
        Payment amount, if any
        <input
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button key={action.to + action.label} type="button" variant="outline" onClick={() => void move(action.to)}>
            {action.label}
          </Button>
        ))}
      </div>
    </section>
  );
}
