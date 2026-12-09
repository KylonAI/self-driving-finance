import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse } from "@/lib/vendor/auth";
import { assertSameOrigin, readJson } from "@/lib/payments/server";
import { rejectPayment } from "@/lib/payments/approvals";
import { paymentDetail, paymentIdFrom } from "@/lib/payments/detail";
export const runtime = "nodejs";
// designated approvers declines with a reason; the request goes back to Needs info and The AP Agent tells the requester.
export async function POST(request: Request, context: { params: Promise<{ paymentId: string }> }) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  await rejectPayment(request, viewer, describeRequestActor(requestActor(request)), id, await readJson(request));
  return Response.json(await paymentDetail(request, id, viewer), { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
