import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { HttpError, paymentViewer, errorResponse, type PaymentViewer } from "@/lib/vendor/auth";
import { assertSameOrigin, readJson } from "@/lib/payments/server";
import { approvalSettings, saveApprovalSettings } from "@/lib/payments/settings";
import { settingsRefusal } from "@/lib/payments/settings-rules";
import type { ApprovalSettings } from "@/lib/payments/approval-rules";
export const runtime = "nodejs";
const answer = (viewer: PaymentViewer, settings: ApprovalSettings) => Response.json({
 settings, can_edit: settingsRefusal(viewer, settings, viewer) === null,
 people: [...viewer.people].map(([id, name]) => ({ id, name })),
}, { headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
 try {
  const viewer = await paymentViewer(request);
  if (!viewer.member) throw new HttpError(403, "Restricted to vendor-payment Room members.");
  return answer(viewer, await approvalSettings());
 } catch (error) { return errorResponse(error); }
}
export async function PUT(request: Request) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  return answer(viewer, await saveApprovalSettings(viewer, describeRequestActor(requestActor(request)), await readJson(request)));
 } catch (error) { return errorResponse(error); }
}
