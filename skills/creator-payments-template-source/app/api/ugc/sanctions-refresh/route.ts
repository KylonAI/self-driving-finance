import { json } from "@/lib/creator/api";
import { requireTeam } from "@/lib/team-gate";
import { refreshLists } from "@/lib/ugc/sanctions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Team only (weekly Automation): download OFAC's SDN and Consolidated lists again. */
export async function POST(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  try {
    return json({ ok: true, list_date: await refreshLists() });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
}
