import { trustError, trustRequest } from "@/trust/http";

export async function GET() {
  try {
    const { layer } = await trustRequest();
    const items = await layer.listQueue();
    return Response.json({ items });
  } catch (error) {
    return trustError(error);
  }
}
