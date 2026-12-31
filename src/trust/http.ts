import { connection } from "next/server";
import { getAsOf } from "../lib/format";
import { actorFromToken, bearerToken } from "./auth";
import { getTrustLayer } from "./local";
import { TrustRefusal, type TrustActor } from "./types";

export async function trustRequest(): Promise<{
  asOf: string;
  layer: ReturnType<typeof getTrustLayer>;
}> {
  await connection();
  return { asOf: getAsOf(), layer: getTrustLayer() };
}

export function actorFromRequest(request: Request): TrustActor {
  return actorFromToken(bearerToken(request.headers.get("authorization")));
}

export function trustError(error: unknown): Response {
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
