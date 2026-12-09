import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse } from "@/lib/vendor/auth";
import { assertSameOrigin, readJson } from "@/lib/payments/server";
import { approvePayment } from "@/lib/payments/approvals";
import { paymentDetail, paymentIdFrom } from "@/lib/payments/detail";
export const runtime = "nodejs";
// designated approvers approves in person. The approval that completes a request is posted in the payment's
// thread as their own message, which wakes the AP Agent to hand it to the Finance Agent.
export async function POST(request: Request, context: { params: Promise<{ paymentId: string }> }) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  await approvePayment(request, viewer, describeRequestActor(requestActor(request)), id, await readJson(request));
  return Response.json(await paymentDetail(request, id, viewer), { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
