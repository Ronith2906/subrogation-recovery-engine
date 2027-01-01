import { connection } from "next/server";
import { getAsOf } from "../lib/format";
import { actorFromToken, bearerToken } from "./auth";
import { BrowserLogRefusal, browserLayer, browserLogEnabled } from "./browser";
import { getTrustLayer } from "./local";
import type { EvidenceRecord } from "./store";
import { TrustRefusal, type TrustActor, type TrustLayer } from "./types";

export async function trustRequest(): Promise<{
  asOf: string;
  layer: ReturnType<typeof getTrustLayer>;
}> {
  await connection();
  return { asOf: getAsOf(), layer: getTrustLayer() };
}

/**
 * Like trustRequest, but in browser mode the layer runs on the log the browser
 * sent in body.records, and browserLog() gives the updated log to send back.
 */
export async function trustRequestWithLog(body: Record<string, unknown>): Promise<{
  asOf: string;
  layer: TrustLayer;
  browserLog: () => EvidenceRecord[] | undefined;
}> {
  await connection();
  const asOf = getAsOf();
  if (!browserLogEnabled()) {
    return { asOf, layer: getTrustLayer(), browserLog: () => undefined };
  }
  const { layer, store } = browserLayer(body.records);
  return { asOf, layer, browserLog: () => store.snapshot() };
}

export function actorFromRequest(request: Request): TrustActor {
  return actorFromToken(bearerToken(request.headers.get("authorization")));
}

export function trustError(error: unknown): Response {
  if (error instanceof BrowserLogRefusal) {
    return Response.json(
      { error: error.message, resetLog: true },
      { status: error.status },
    );
  }
  if (error instanceof TrustRefusal) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Trust layer failed.";
  return Response.json({ error: message }, { status: 500 });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new TrustRefusal(422, "JSON object required.");
    }
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof TrustRefusal) throw error;
    throw new TrustRefusal(422, "JSON object required.");
  }
}
