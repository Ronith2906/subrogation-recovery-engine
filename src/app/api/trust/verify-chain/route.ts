import { trustError, trustRequest } from "@/trust/http";

export async function GET() {
  try {
    const { layer } = await trustRequest();
    const report = await layer.verifyChain();
    return Response.json({
      ...report,
      note: "Save headSeq and headHash outside this log: a removed tail or a full rewrite is detectable only against a previously saved head.",
    });
  } catch (error) {
    return trustError(error);
  }
}
