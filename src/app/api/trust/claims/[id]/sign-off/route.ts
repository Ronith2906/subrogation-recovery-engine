import { actorFromRequest, readJson, trustError, trustRequest } from "@/trust/http";
import { TrustRefusal } from "@/trust/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { layer } = await trustRequest();
    const actor = actorFromRequest(request);
    const body = await readJson(request);
    const action = body.action;
    const decisionHash = body.decisionHash;
    const rationale = body.rationale;
    if (action !== "approve" && action !== "reject") {
      throw new TrustRefusal(422, "action must be approve or reject.");
    }
    if (typeof decisionHash !== "string" || decisionHash.length === 0) {
      throw new TrustRefusal(422, "decisionHash is required.");
    }
    if (typeof rationale !== "string") {
      throw new TrustRefusal(422, "rationale is required.");
    }
    const result = await layer.signOff({
      claimId: id,
      actor,
      action,
      decisionHash,
      rationale,
    });
    return Response.json(result);
  } catch (error) {
    return trustError(error);
  }
}
