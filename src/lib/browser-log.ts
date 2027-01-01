"use client";

import type { EvidenceRecord } from "@/trust/store";

/**
 * The public demo keeps each visitor's decision log in their own browser,
 * because a serverless host does not share files between requests. The server
 * checks the hash chain each time and sends back the updated log. When the
 * server keeps its own log, it sends none back and nothing is stored here.
 */
const KEY = "recovery-desk:evidence";

function readLog(): EvidenceRecord[] | undefined {
  try {
    const text = window.localStorage.getItem(KEY);
    if (!text) return undefined;
    const value = JSON.parse(text) as unknown;
    return Array.isArray(value) ? (value as EvidenceRecord[]) : undefined;
  } catch {
    return undefined;
  }
}

function saveLog(records: EvidenceRecord[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // Storage full or blocked: the demo still works for this page view.
  }
}

export function clearBrowserLog(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

export interface TrustCallResult<T> {
  ok: boolean;
  status: number;
  body: T & { error?: string };
}

/** POSTs a trust call with this browser's log and saves the log it gets back. */
export async function trustCall<T>(
  url: string,
  payload: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<TrustCallResult<T>> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const records = readLog();
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(records ? { ...payload, records } : payload),
    });
    const body = (await response.json()) as T & {
      error?: string;
      resetLog?: boolean;
      browserLog?: EvidenceRecord[];
    };
    if (body.resetLog && attempt === 0) {
      // The saved log was damaged or full: start this browser's log again.
      clearBrowserLog();
      continue;
    }
    if (Array.isArray(body.browserLog)) saveLog(body.browserLog);
    delete body.browserLog;
    delete body.resetLog;
    return { ok: response.ok, status: response.status, body };
  }
  throw new Error("unreachable");
}
