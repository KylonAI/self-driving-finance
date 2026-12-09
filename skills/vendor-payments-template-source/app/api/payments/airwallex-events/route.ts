import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { requireRoomMemberWithRoster, errorResponse } from "@/lib/vendor/auth";
import { applyAirwallexEvent, assertSameOrigin, getPayment, readJson } from "@/lib/payments/server";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
// Airwallex transfer events from the Finance Agent's webhook and daily check. Only writes the record.
export async function POST(request: Request) {
 try {
  assertSameOrigin(request);
  const { actor } = await requireRoomMemberWithRoster(request);
  const result = await applyAirwallexEvent(actor, describeRequestActor(requestActor(request)), await readJson(request));
  const found = await getPayment(result!.id);
  return Response.json({ record_id: result!.id, applied: result!.applied, reason: result!.reason, payment: found?.payment ?? null }, { headers });
 } catch (error) { return errorResponse(error); }
}
