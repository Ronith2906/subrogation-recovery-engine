import type { FactOverlay } from "@/lib/types";
import { actorFromRequest, readJson, trustError, trustRequest } from "@/trust/http";

function overlayOf(body: Record<string, unknown>): FactOverlay | undefined {
  const overlay = body.overlay;
  if (overlay === undefined) return undefined;
  if (!overlay || typeof overlay !== "object" || Array.isArray(overlay)) {
    return undefined;
  }
  const value = overlay as Record<string, unknown>;
  const next: FactOverlay = {};
  if (typeof value.adverseCarrier === "string") {
    next.adverseCarrier = value.adverseCarrier;
  }
  if (typeof value.adversePolicy === "string") {
    next.adversePolicy = value.adversePolicy;
  }
  return next;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { asOf, layer } = await trustRequest();
    const actor = actorFromRequest(request);
    const body = await readJson(request);
    // Scores, decisions, and claim files from the browser are ignored.
    const result = await layer.decide({
      claimId: id,
      overlay: overlayOf(body),
      actor,
      asOf,
    });
    return Response.json(result);
  } catch (error) {
    return trustError(error);
  }
}
