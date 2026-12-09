import { json, readJsonBody } from "@/lib/creator/api";
import { requireTeam } from "@/lib/team-gate";
import { rescreen } from "@/lib/ugc/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Team only (the monthly payout check): re-screen the current payment details of these applications (all if none). */
export async function POST(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  const ids = Array.isArray(body?.application_ids) ? body!.application_ids.filter((x): x is string => typeof x === "string" && /^UGC-[0-9A-Z-]{6,30}$/.test(x)) : null;
  return json({ results: await rescreen(ids) });
}
