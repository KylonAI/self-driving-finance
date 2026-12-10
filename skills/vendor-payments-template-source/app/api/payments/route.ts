import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse, HttpError } from "@/lib/vendor/auth";
import { notifyOutsideRequest } from "@/lib/payments/notices";
import { deliverHandoff } from "@/lib/payments/handoff";
import { paymentDetail } from "@/lib/payments/detail";
import { approvalStates } from "@/lib/payments/approvals";
import { usdTotals } from "@/lib/payments/fx";
import { assertSameOrigin, createPayment, forRequester, listPayments, memberNames, parseListQuery, readJson, requesterFacets, withNames } from "@/lib/payments/server";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
// vendor-payment Room members see every request; anyone else in the workspace sees the ones they filed.
export async function GET(request: Request) {
 try {
  const viewer = await paymentViewer(request);
  const query = parseListQuery(new URL(request.url));
  // Airwallex mismatches are the Room's business, not the requester's.
  if (!viewer.member && (query.view === "mismatch" || query.view === "approval")) throw new HttpError(400, "Invalid view.");
  const list = await listPayments({ ...query, requester: viewer.member ? null : viewer.actor });
  const facets = viewer.member ? await requesterFacets() : [];
  const names = await memberNames(request, [...list.payments.flatMap(p => [p.requester_id, p.requested_via]), ...facets.map(f => f.id)], viewer.names);
  const payments = withNames(list.payments, names);
  // One USD figure for paid and still open; the per-currency totals stay in the response.
  const usd = await usdTotals(list.totals);
  if (viewer.member) {
   const states = await approvalStates(payments);
   const requesters = facets.map(f => ({ ...f, name: f.id ? names.get(f.id) ?? null : null }));
   return Response.json({ ...list, usd_totals: usd, facets: { requesters }, payments: payments.map(p => ({ ...p, approval: states.get(p.id) ?? null })) }, { headers });
  }
  return Response.json({ ...list, usd_totals: usd, counts: { ...list.counts, mismatch: 0, approval: 0 }, payments: payments.map(forRequester) }, { headers });
 } catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const input = await readJson(request);
  const self = viewer.human ? (await memberNames(request, [viewer.actor], viewer.names)).get(viewer.actor) ?? null : null;
  const actor = requestActor(request);
  const label = describeRequestActor(actor);
  const { id, handoffId } = await createPayment(viewer, label, input, self, actor.callerId);
  if (!viewer.member) await notifyOutsideRequest(id, self);
  // Requests that still need finance work go straight to the Finance Agent's intake.
  if (handoffId) await deliverHandoff(handoffId, label);
  return Response.json({ record_id: id, ...(await paymentDetail(request, id, viewer)) }, { status: 201, headers });
 } catch (error) { return errorResponse(error); }
}
