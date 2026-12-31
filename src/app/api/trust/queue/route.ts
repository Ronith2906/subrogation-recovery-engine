import { bearerToken } from "@/trust/auth";
import { trustError, trustRequest } from "@/trust/http";

export async function GET(request: Request) {
  try {
    const { layer } = await trustRequest();
    // With the compliance engine, the queue is the caller's own: their token decides it.
    const items = await layer.listQueue(bearerToken(request.headers.get("authorization")) ?? undefined);
    return Response.json({ items });
  } catch (error) {
    return trustError(error);
  }
}
