import { cookies } from "next/headers";
import { connection } from "next/server";
import {
  actorFromUser,
  requirePilotUser,
  SESSION_COOKIE,
  type OrgUser,
} from "../auth/accounts";
import { getDatabase } from "../db/sqlite";
import { loadClaim } from "../lib/book";
import { getAsOf } from "../lib/format";
import { pilotMode } from "../lib/mode";
import { LocalTrustLayer } from "../trust/local";
import { SqliteEvidenceStore } from "../trust/sqlite-store";
import { TrustRefusal, type TrustActor, type TrustLayer } from "../trust/types";
import { getTrustLayer } from "../trust/local";

export function cookieFromHeader(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export async function sessionTokenFromCookies(): Promise<string | undefined> {
  await connection();
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

export function pilotUserFromRequest(request: Request): OrgUser {
  const db = getDatabase();
  return requirePilotUser(db, cookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE));
}

export async function pilotUserFromCookies(): Promise<OrgUser> {
  const db = getDatabase();
  return requirePilotUser(db, await sessionTokenFromCookies());
}

export function pilotLayer(user: OrgUser): { layer: TrustLayer; actor: TrustActor; orgId: string } {
  const db = getDatabase();
  const store = new SqliteEvidenceStore(db, user.orgId);
  const layer = new LocalTrustLayer(store, (id, asOf) => loadClaim(id, asOf, user.orgId, db));
  return { layer, actor: actorFromUser(user), orgId: user.orgId };
}

export async function deskLayer(request?: Request): Promise<{
  asOf: string;
  layer: TrustLayer;
  actor?: TrustActor;
  orgId?: string;
}> {
  const asOf = getAsOf();
  if (!pilotMode()) {
    return { asOf, layer: getTrustLayer() };
  }
  const user = request ? pilotUserFromRequest(request) : await pilotUserFromCookies();
  const { layer, actor, orgId } = pilotLayer(user);
  return { asOf, layer, actor, orgId };
}

export function assertPilot(): void {
  if (!pilotMode()) {
    throw new TrustRefusal(404, "This route is only available in pilot mode.");
  }
}
