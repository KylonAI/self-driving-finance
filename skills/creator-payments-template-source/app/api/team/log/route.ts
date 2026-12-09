import { randomUUID } from "node:crypto";
import { json, readJsonBody } from "@/lib/creator/api";
import { executeQuery, queryRows, type DbRow } from "@/lib/db";
import { handleKey } from "@/lib/creator/constants";
import { requireTeam } from "@/lib/team-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const handle = new URL(request.url).searchParams.get("handle") ?? "";
  if (!handle) return json({ error: "handle_required" }, 400);
  const rows = await queryRows<DbRow>(
    "SELECT id, occurred_at, room, actor, body, link FROM payment_log WHERE handle_key = ? ORDER BY occurred_at ASC, created_at ASC",
    [handleKey(handle)],
  );
  return json({ entries: rows.map((r) => ({ ...r, occurred_at: r.occurred_at instanceof Date ? r.occurred_at.toISOString() : String(r.occurred_at) })) });
}

export async function POST(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  const handle = String(body?.handle ?? "").trim();
  const text = String(body?.body ?? "").trim();
  if (!handle || !text) return json({ error: "handle_and_body_required" }, 400);
  if (text.length > 2000) return json({ error: "body_too_long" }, 400);
  const id = `log_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await executeQuery(
    "INSERT INTO payment_log (id, handle_key, occurred_at, room, actor, body, link) VALUES (?, ?, now(), ?, ?, ?, ?)",
    [id, handleKey(handle), String(body?.room ?? "Creator Payments") || null, String(body?.actor ?? "") || null, text, String(body?.link ?? "") || null],
  );
  return json({ id }, 201);
}
