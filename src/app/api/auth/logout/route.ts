import { logout, SESSION_COOKIE } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { cookieFromHeader } from "@/pilot/context";
import { trustError } from "@/trust/http";

export async function POST(request: Request) {
  try {
    logout(getDatabase(), cookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE));
    const response = Response.json({ ok: true });
    response.headers.append(
      "set-cookie",
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    );
    return response;
  } catch (error) {
    return trustError(error);
  }
}
