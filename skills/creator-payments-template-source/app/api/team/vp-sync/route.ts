import { json, readJsonBody } from "@/lib/creator/api";
import { saveVpSync, validateTickets } from "@/lib/creator/vp-sync";
import { requireAdmin } from "@/lib/admin-gate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const { tickets, errors } = validateTickets(body.tickets);
  if (errors.length) return json({ error: "validation_failed", errors }, 422);
  if (!tickets.length) return json({ error: "validation_failed", errors: ["refusing to replace the mirror with an empty listing"] }, 422);
  const result = await saveVpSync(tickets);
  return json({ ok: true, ...result });
}
