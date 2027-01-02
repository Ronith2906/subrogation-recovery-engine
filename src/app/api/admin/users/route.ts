import { actorFromUser, createUser, listUsers } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { assertPilot, pilotUserFromRequest } from "@/pilot/context";
import { readJson, trustError } from "@/trust/http";

export async function GET(request: Request) {
  try {
    assertPilot();
    const user = pilotUserFromRequest(request);
    return Response.json({ users: listUsers(getDatabase(), user.orgId) });
  } catch (error) {
    return trustError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertPilot();
    const user = pilotUserFromRequest(request);
    const body = await readJson(request);
    const created = createUser(getDatabase(), actorFromUser(user), {
      email: String(body.email ?? ""),
      name: String(body.name ?? ""),
      role: String(body.role ?? ""),
      password: String(body.password ?? ""),
    });
    return Response.json({ user: created });
  } catch (error) {
    return trustError(error);
  }
}
