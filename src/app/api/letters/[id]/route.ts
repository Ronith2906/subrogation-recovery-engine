import { getDatabase } from "@/db/sqlite";
import { loadClaim } from "@/lib/book";
import { getAsOf } from "@/lib/format";
import { runCase } from "@/lib/engine";
import { ensureApprovedLetter, getLetter, transitionLetter } from "@/letters/lifecycle";
import { assertPilot, pilotLayer, pilotUserFromRequest } from "@/pilot/context";
import { actorFromUser } from "@/auth/accounts";
import { SqliteEvidenceStore } from "@/trust/sqlite-store";
import { readJson, trustError } from "@/trust/http";
import { TrustRefusal } from "@/trust/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertPilot();
    const user = pilotUserFromRequest(request);
    const { id } = await context.params;
    return Response.json({ letter: getLetter(getDatabase(), user.orgId, id) });
  } catch (error) {
    return trustError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertPilot();
    const user = pilotUserFromRequest(request);
    const { id } = await context.params;
    const body = await readJson(request);
    const db = getDatabase();
    const asOf = getAsOf();
    const claim = loadClaim(id, asOf, user.orgId, db);
    if (!claim) throw new TrustRefusal(404, "That claim is not on this book.");
    const { layer } = pilotLayer(user);
    const trust = await layer.getClaimTrust(id, asOf);
    const latest = trust.latest;
    if (!latest || latest.decision !== "release" || !latest.final || latest.signOffStatus === "rejected") {
      throw new TrustRefusal(422, "A demand can be tracked only after the release is final.");
    }
    const file = runCase(claim, asOf);
    const demandAmount = file.quantum.demandAmount.toFixed(2);
    ensureApprovedLetter(db, user.orgId, id, demandAmount);
    if (typeof body.to !== "string") {
      throw new TrustRefusal(422, "to is required.");
    }
    const letter = await transitionLetter(
      db,
      new SqliteEvidenceStore(db, user.orgId),
      user.orgId,
      actorFromUser(user),
      {
        claimId: id,
        to: body.to,
        note: typeof body.note === "string" ? body.note : "",
        amount: typeof body.amount === "string" ? body.amount : undefined,
        demandAmount,
      },
    );
    return Response.json({ letter });
  } catch (error) {
    return trustError(error);
  }
}
