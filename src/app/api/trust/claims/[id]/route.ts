import { readJson, trustError, trustRequest, trustRequestWithLog } from "@/trust/http";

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

/** Same as GET, for the public demo: the body carries the browser's own log. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await readJson(request);
    const { asOf, layer, browserLog } = await trustRequestWithLog(body);
    const trust = await layer.getClaimTrust(id, asOf);
    return Response.json({ ...trust, browserLog: browserLog() });
  } catch (error) {
    return trustError(error);
  }
}
