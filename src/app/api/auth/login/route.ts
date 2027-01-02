import { login, SESSION_COOKIE } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { bootstrapPilot } from "@/auth/accounts";
import { pilotMode } from "@/lib/mode";
import { readJson, trustError } from "@/trust/http";
import { TrustRefusal } from "@/trust/types";

export async function POST(request: Request) {
  try {
    if (!pilotMode()) throw new TrustRefusal(404, "Sign-in is only used in pilot mode.");
    const db = getDatabase();
    bootstrapPilot(db);
    const body = await readJson(request);
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      throw new TrustRefusal(422, "Email and password are required.");
    }
    const { token, user } = login(db, body.email, body.password);
    const response = Response.json({ user: { name: user.name, role: user.role, email: user.email } });
    response.headers.append(
      "set-cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`,
    );
    return response;
  } catch (error) {
    return trustError(error);
  }
}
