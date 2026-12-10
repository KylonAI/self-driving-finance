import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse } from "@/lib/vendor/auth";
import { assertSameOrigin, readJson, updatePayment } from "@/lib/payments/server";
import { paymentDetail, paymentIdFrom } from "@/lib/payments/detail";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
type Context = { params: Promise<{ paymentId: string }> };
export async function GET(request: Request, context: Context) {
 try { const viewer = await paymentViewer(request); return Response.json(await paymentDetail(request, paymentIdFrom((await context.params).paymentId), viewer), { headers }); }
 catch (error) { return errorResponse(error); }
}
export async function PATCH(request: Request, context: Context) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  await updatePayment(viewer, describeRequestActor(requestActor(request)), id, await readJson(request));
  return Response.json(await paymentDetail(request, id, viewer), { headers });
 } catch (error) { return errorResponse(error); }
}
