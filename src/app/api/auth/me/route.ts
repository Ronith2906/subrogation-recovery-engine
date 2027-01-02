import { SESSION_COOKIE, userFromSession } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { pilotMode } from "@/lib/mode";
import { cookieFromHeader } from "@/pilot/context";
import { trustError } from "@/trust/http";

export async function GET(request: Request) {
  try {
    if (!pilotMode()) return Response.json({ mode: "demo", user: null });
    const user = userFromSession(
      getDatabase(),
      cookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE),
    );
    return Response.json({
      mode: "pilot",
      user: user ? { name: user.name, role: user.role, email: user.email } : null,
    });
  } catch (error) {
    return trustError(error);
  }
}
