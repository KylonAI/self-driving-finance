import { json, nextCursor, pageParams } from "@/lib/creator/api";
import { listRecords, toRecord } from "@/lib/creator/server";
import { requireTeam } from "@/lib/team-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const { limit, offset, handle } = pageParams(request);
  const { rows, hasMore } = await listRecords("payment_details", limit, offset, handle);
  return json({
    entity_id: "payment_details",
    records: rows.map((row) => toRecord("payment_details", row)),
    pagination: { limit, has_more: hasMore, next_cursor: nextCursor(offset, limit, hasMore) },
  });
}
