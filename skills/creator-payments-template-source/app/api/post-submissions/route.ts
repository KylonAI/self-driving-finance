import { json, nextCursor, pageParams } from "@/lib/creator/api";
import { listRecords, toRecord } from "@/lib/creator/server";
import { requireTeam } from "@/lib/team-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const { limit, offset, handle } = pageParams(request);
  const { rows, hasMore } = await listRecords("post_submissions", limit, offset, handle);
  return json({
    entity_id: "post_submissions",
    records: rows.map((row) => toRecord("post_submissions", row)),
    pagination: { limit, has_more: hasMore, next_cursor: nextCursor(offset, limit, hasMore) },
  });
}
