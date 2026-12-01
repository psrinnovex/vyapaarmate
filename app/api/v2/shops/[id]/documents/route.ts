import { grantFor } from "@/server/auth/session";
import { json, route } from "@/server/http";
import { listDocuments } from "@/server/media/service";

/** The business's uploaded documents (PAN, bank proof, licences): its owner and VyapaarMate reviewers. */
export const GET = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const rows = await listDocuments(await grantFor(request), id);
  return json({ documents: rows.map((r) => ({ id: r.id, label: r.label, pdf: r.content_type === "application/pdf", at: new Date(r.created_at).getTime() })) });
});
