import { json, readJsonBody } from "@/lib/creator/api";
import { getRecord, toRecord, updateRecord } from "@/lib/creator/server";
import { requireAdmin } from "@/lib/admin-gate";

// Full payout details (bank, tax, contact) are limited to finance roles listed in
// PAYMENT_ADMIN_IDS. Other workspace members only see post submissions.
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ payment_detail_id: string }> };

export async function GET(request: Request, context: Context) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { payment_detail_id: id } = await context.params;
  const row = await getRecord("payment_details", id);
  if (!row) return json({ error: "not_found" }, 404);
  return json(toRecord("payment_details", row));
}

export async function PATCH(request: Request, context: Context) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { payment_detail_id: id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const patch = (body.data && typeof body.data === "object" ? body.data : body) as Record<string, unknown>;
  const result = await updateRecord("payment_details", id, patch);
  if ("error" in result) return json({ error: result.error }, result.error === "not_found" ? 404 : 400);
  return json(toRecord("payment_details", result.row));
}
