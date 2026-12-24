import { paymentViewer, errorResponse } from "@/lib/vendor/auth";
import { memberNames } from "@/lib/payments/server";
import type { Place, Viewer } from "@/lib/payments/schema";
import { isApprover } from "@/lib/payments/approval-rules";
import { approvalSettings } from "@/lib/payments/settings";
export const runtime = "nodejs";
// Who is asking: vendor-payment Room members see every request, everyone else their own;
// Designated approvers (in person) can also approve.
export async function GET(request: Request) {
 try {
  const viewer = await paymentViewer(request);
  const names = await memberNames(request, [viewer.actor], viewer.names);
  const me: Viewer = { actor: viewer.actor, name: names.get(viewer.actor) ?? null, human: viewer.human, delegated: viewer.delegated, room_member: viewer.member, approver: viewer.human && !viewer.delegated && isApprover(await approvalSettings(), viewer.actor) };
  const place: Place = { workspace_id: process.env.KYLON_WORKSPACE_ID ?? "", room_id: process.env.KYLON_ROOM_ID ?? "" };
  return Response.json({ viewer: me, place }, { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
