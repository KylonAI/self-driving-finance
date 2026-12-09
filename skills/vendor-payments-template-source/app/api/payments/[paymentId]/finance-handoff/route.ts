import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse, HttpError } from "@/lib/vendor/auth";
import { assertSameOrigin } from "@/lib/payments/server";
import { paymentDetail, paymentIdFrom } from "@/lib/payments/detail";
import { deliverHandoff, handoffReadiness, queueResend } from "@/lib/payments/handoff";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
type Context = { params: Promise<{ paymentId: string }> };
// A Room member sends a request to the Finance Agent's intake: requests filed before automatic handoff,
// or after a send failed or went unconfirmed. Ids only; it approves and pays nothing.
export async function POST(request: Request, context: Context) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  if (!viewer.member) throw new HttpError(403, "Only vendor-payment Room members can send a request to finance.");
  if (handoffReadiness() === "not_configured") throw new HttpError(503, "Sending to finance is not set up yet: the Finance Agent's intake address is missing. Nothing was sent.");
  const label = describeRequestActor(requestActor(request));
  await deliverHandoff(await queueResend(id, label), label);
  return Response.json(await paymentDetail(request, id, viewer), { headers });
 } catch (error) { return errorResponse(error); }
}
