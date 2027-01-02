import { actorFromUser } from "@/auth/accounts";
import { getDatabase } from "@/db/sqlite";
import { saveClaim } from "@/lib/book";
import { parseClaimImport } from "@/import/claims";
import { claimIdFromDocumentName, saveDocument } from "@/pilot/documents";
import { assertPilot, pilotUserFromRequest } from "@/pilot/context";
import { SqliteEvidenceStore } from "@/trust/sqlite-store";
import { trustError } from "@/trust/http";
import { TrustRefusal } from "@/trust/types";

export async function POST(request: Request) {
  try {
    assertPilot();
    const user = pilotUserFromRequest(request);
    if (user.role !== "examiner" && user.role !== "admin") {
      throw new TrustRefusal(403, "Only an examiner or admin can import claims.");
    }
    const form = await request.formData();
    const claimsFile = form.get("claims");
    if (!(claimsFile instanceof File)) {
      throw new TrustRefusal(422, "Attach a claims file named claims (JSON or CSV).");
    }
    const parsed = parseClaimImport(claimsFile.name, await claimsFile.text());
    if (parsed.issues.length > 0) {
      return Response.json({ error: "The import was refused.", issues: parsed.issues }, { status: 422 });
    }

    const db = getDatabase();
    const known = new Set(parsed.claims.map((claim) => claim.id));
    const documents = form.getAll("documents").filter((item): item is File => item instanceof File);
    const pending: { claimId: string; file: File }[] = [];
    const issues = [];
    for (const file of documents) {
      const named = claimIdFromDocumentName(file.name);
      if (!named) {
        issues.push({
          row: null,
          claimId: null,
          field: "documents",
          message: `${file.name}: name supporting files as CLAIMID__filename.pdf so the desk knows which claim they belong to.`,
        });
        continue;
      }
      if (!known.has(named.claimId)) {
        const exists = db
          .prepare("SELECT id FROM claims WHERE org_id = ? AND id = ?")
          .get(user.orgId, named.claimId);
        if (!exists) {
          issues.push({
            row: null,
            claimId: named.claimId,
            field: "documents",
            message: `${file.name}: claim ${named.claimId} is not in this import and is not already on the book.`,
          });
          continue;
        }
      }
      pending.push({ claimId: named.claimId, file });
    }
    if (issues.length > 0) {
      return Response.json({ error: "The import was refused.", issues }, { status: 422 });
    }

    for (const claim of parsed.claims) saveClaim(db, user.orgId, claim);

    const savedDocs = [];
    for (const item of pending) {
      const bytes = Buffer.from(await item.file.arrayBuffer());
      savedDocs.push(
        saveDocument(db, user.orgId, item.claimId, user.id, {
          name: item.file.name,
          type: item.file.type || "application/octet-stream",
          bytes,
        }),
      );
    }

    const store = new SqliteEvidenceStore(db, user.orgId);
    await store.append(
      "claims_imported",
      {
        claimIds: parsed.claims.map((claim) => claim.id),
        documentCount: savedDocs.length,
        importedBy: actorFromUser(user),
      },
      null,
    );

    return Response.json({
      imported: parsed.claims.map((claim) => claim.id),
      documents: savedDocs,
    });
  } catch (error) {
    return trustError(error);
  }
}
