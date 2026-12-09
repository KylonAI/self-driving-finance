import { json, readJsonBody } from "@/lib/creator/api";
import { getRecord, toRecord, updateRecord } from "@/lib/creator/server";
import { requireTeam } from "@/lib/team-gate";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ post_submission_id: string }> };

export async function GET(request: Request, context: Context) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const { post_submission_id: id } = await context.params;
  const row = await getRecord("post_submissions", id);
  if (!row) return json({ error: "not_found" }, 404);
  return json(toRecord("post_submissions", row));
}

export async function PATCH(request: Request, context: Context) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const { post_submission_id: id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const patch = (body.data && typeof body.data === "object" ? body.data : body) as Record<string, unknown>;
  const result = await updateRecord("post_submissions", id, patch);
  if ("error" in result) return json({ error: result.error }, result.error === "not_found" ? 404 : 400);
  return json(toRecord("post_submissions", result.row));
}
