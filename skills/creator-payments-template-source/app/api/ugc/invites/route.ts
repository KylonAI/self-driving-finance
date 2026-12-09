import { json, readJsonBody } from "@/lib/creator/api";
import { requireTeam } from "@/lib/team-gate";
import { createInvite } from "@/lib/ugc/server";

export const dynamic = "force-dynamic";

/** Team only (the approval email Automation): one invite per approved UGC applicant, reused if it exists. */
export async function POST(request: Request) {
  const denied = await requireTeam(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  const s = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const application_id = s(body?.application_id, 40);
  const name = s(body?.name);
  const email = s(body?.email, 320);
  if (!/^UGC-[0-9A-Z-]{6,30}$/.test(application_id) || !name || !email) return json({ error: "invalid_body" }, 400);
  const invite = await createInvite({
    application_id, name, email,
    ugc_record_id: s(body?.ugc_record_id, 80) || null,
    country: s(body?.country, 2).toUpperCase() || null,
    is_test: body?.is_test === true,
    token: s(body?.token, 64),
  });
  const origin = new URL(request.url).origin;
  return json({ ok: true, token: invite.token, url: `${origin}/ugc/${invite.token}` }, 201);
}
