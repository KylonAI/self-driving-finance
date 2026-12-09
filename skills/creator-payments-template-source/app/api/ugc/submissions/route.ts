import { json } from "@/lib/creator/api";
import { requireTeam } from "@/lib/team-gate";
import { submissionsSince } from "@/lib/ugc/server";

export const dynamic = "force-dynamic";

/** Team only (the #ugc sync Automation): submissions after ?after=<ISO time>, accounts as last four only. */
export async function GET(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const after = new URL(request.url).searchParams.get("after") || "1970-01-01T00:00:00Z";
  if (Number.isNaN(Date.parse(after))) return json({ error: "invalid_after" }, 400);
  return json({ submissions: await submissionsSince(after) });
}
