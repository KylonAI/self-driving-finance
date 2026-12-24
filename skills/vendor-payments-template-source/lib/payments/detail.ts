import "server-only";
import { HttpError, type PaymentViewer } from "@/lib/vendor/auth";
import { actorIds, actorName, eventsForRequester, forRequester, getPayment, memberNames, withNames } from "@/lib/payments/server";
import { latestHandoff } from "@/lib/payments/handoff";
import { approvalRecords, stateOf } from "@/lib/payments/approvals";
import { approvalSettings } from "@/lib/payments/settings";

export function paymentIdFrom(raw: string) {
 if (!/^pay_[A-Za-z0-9]{6,40}$/.test(raw)) throw new HttpError(404, "Payment request not found.");
 return raw;
}

// One request with its history. The requester can always open their own; the Room sees all,
// including the latest handoff to the Finance Agent.
export async function paymentDetail(request: Request, id: string, viewer: PaymentViewer) {
 const found = await getPayment(id);
 if (!found || (!viewer.member && found.payment.requester_id !== viewer.actor)) throw new HttpError(404, "Payment request not found.");
 const names = await memberNames(request, [found.payment.requester_id, found.payment.requested_via, ...found.events.flatMap(e => actorIds(e.actor))], viewer.names);
 const payment = withNames([found.payment], names)[0];
 const events = found.events.map(e => ({ ...e, actor_name: actorName(e.actor, names) }));
 if (viewer.member) {
  const records = (await approvalRecords([id])).get(id) ?? [];
  return { payment, events, handoff: await latestHandoff(id), approval: stateOf(payment, records, await approvalSettings()) };
 }
 return { payment: forRequester(payment), events: eventsForRequester(events, viewer.actor) };
}
