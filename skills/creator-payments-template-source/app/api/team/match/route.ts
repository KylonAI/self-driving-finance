import { json } from "@/lib/creator/api";
import { buildMatchRows } from "@/lib/creator/match";
import { LAUNCH_POST_IDS } from "@/lib/creator/x-check";
import { requireAdmin } from "@/lib/admin-gate";
import { xSyncSummary } from "@/lib/creator/x-sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const [rows, x_sync] = await Promise.all([
    buildMatchRows(fresh),
    xSyncSummary().catch((e) => {
      console.error("x sync summary failed", e);
      return null;
    }),
  ]);
  return json({ checked_at: new Date().toISOString(), launch_post_ids: [...LAUNCH_POST_IDS], rows, x_sync });
}
