import { paymentViewer, errorResponse } from "@/lib/vendor/auth";
import { assertSameOrigin } from "@/lib/payments/server";
import { retryApprovalHandoff } from "@/lib/payments/approvals";
import { paymentDetail, paymentIdFrom } from "@/lib/payments/detail";
export const runtime = "nodejs";
// Posts an approval that did not reach the thread again. Same request id, so it is never posted twice.
export async function POST(request: Request, context: { params: Promise<{ paymentId: string }> }) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  await retryApprovalHandoff(request, viewer, id);
  return Response.json(await paymentDetail(request, id, viewer), { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
