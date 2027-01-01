import { bearerToken } from "@/trust/auth";
import { trustError, trustRequest } from "@/trust/http";

export async function GET(request: Request) {
  try {
    const { layer } = await trustRequest();
    // With the compliance engine, checking the whole chain takes a reviewer's or auditor's token.
    const report = await layer.verifyChain(bearerToken(request.headers.get("authorization")) ?? undefined);
    return Response.json({
      ...report,
      note: "Save headSeq and headHash outside this log: a removed tail or a full rewrite is detectable only against a previously saved head.",
    });
  } catch (error) {
    return trustError(error);
  }
}
