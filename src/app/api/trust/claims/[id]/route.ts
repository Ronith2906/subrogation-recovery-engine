import { trustError, trustRequest } from "@/trust/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { asOf, layer } = await trustRequest();
    const trust = await layer.getClaimTrust(id, asOf);
    return Response.json(trust);
  } catch (error) {
    return trustError(error);
  }
}
