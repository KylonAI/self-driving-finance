import { json } from "@/lib/creator/api";
import { queryRows, type DbRow } from "@/lib/db";
import { requireTeam } from "@/lib/team-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const rows = await queryRows<DbRow>("SELECT handle_key, kind, label, url, title FROM creator_threads ORDER BY handle_key, sort, label");
  return json({ threads: rows });
}
