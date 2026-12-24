// Shared by the payment pages and the payment API. No bank coordinates live in these records.
import type {ApprovalState} from "@/lib/payments/approval-rules";
export const paymentStatuses = ["requested","needs_info","awaiting_approval","approved","in_transit","paid","failed","closed"] as const;
export type PaymentStatus = typeof paymentStatuses[number];
export const statusLabels: Record<PaymentStatus,string> = {requested:"Requested",needs_info:"Needs info",awaiting_approval:"Awaiting approval",approved:"Approved",in_transit:"Sent",paid:"Paid",failed:"Failed",closed:"Closed"};
export const statusHelp: Record<PaymentStatus,string> = {
 requested:"Raised. Someone needs to check it and prepare the payment.",
 needs_info:"Blocked on missing details, documents or a discrepancy.",
 awaiting_approval:"Checked by the AP Agent and waiting for designated approver confirmation.",
 approved:"Approved by designated approvers. AP Agent hands bank transfers to the Finance Agent; card invoices are paid by the cardholder.",
 in_transit:"Released by the provider or bank, not confirmed paid yet.",
 paid:"Paid according to the provider or card receipt. Not the same as settled; that needs evidence.",
 failed:"Rejected or returned by the provider.",
 closed:"Closed without a payment: cancelled, not needed, or resolved another way.",
};
export const openStatuses: readonly PaymentStatus[] = ["requested","needs_info","awaiting_approval","approved","in_transit","failed"];
export const listViews = ["all","approval","open","paid","closed","mismatch"] as const;
export type ListView = typeof listViews[number];
export const listViewLabels: Record<ListView,string> = {all:"All",approval:"Awaiting approval",open:"Open",paid:"Paid",closed:"Closed",mismatch:"Mismatch"};
export const categories = ["creator","agency","event","software","professional_services","ads","other"] as const;
export type Category = typeof categories[number];
export const categoryLabels: Record<Category,string> = {creator:"Creator / sponsorship",agency:"Agency",event:"Event",software:"Software",professional_services:"Professional services",ads:"Ads billing",other:"Other"};
export const entities = ["entity_us","entity_intl"] as const;
export type Entity = typeof entities[number];
export const entityLabels: Record<Entity,string> = {entity_us:process.env.NEXT_PUBLIC_ENTITY_US_LABEL||"US Entity",entity_intl:process.env.NEXT_PUBLIC_ENTITY_INTL_LABEL||"International Entity"};
// Progress shown on each request. Needs info and failed keep their position but are flagged.
// "Paid" is the provider's word; "Settled" needs separate evidence (settled_at + settled_basis).
export const progressSteps = ["Requested","Approved","Sent","Paid","Settled"] as const;
export function progressIndex(status: PaymentStatus): number {
 if (status === "paid") return 3;
 if (status === "in_transit" || status === "failed") return 2;
 if (status === "approved") return 1;
 return 0;
}
export interface Payment {
 id:string; ref_no:number; payee:string; purpose:string|null; category:Category; amount:string|null; currency:string;
 status:PaymentStatus; next_step:string|null; requester_id:string|null; requester_name:string|null;
 requested_on:string; due_on:string|null; paying_entity:Entity|null; rail:string|null; provider_ref:string|null;
 invoice_number:string|null; invoice_file_id:string|null; issued_on:string|null; invoice_name:string|null; invoice_type:string|null; invoice_sha256:string|null; submission_invoice_name?:string|null; payment_note:string|null; sent_on:string|null; paid_on:string|null;
 thread_root_id:string|null; submission_id:string|null; submission_name?:string|null; created_by:string; updated_by:string;
 // The Agent that relayed the request for the requester ("via @APAgent").
 requested_via:string|null; requested_via_name?:string|null;
 // Filled from Airwallex by the webhook and the daily reconciliation.
 airwallex_transfer_id:string|null; amount_sent:string|null; amount_sent_currency:string|null; fee:string|null; fee_currency:string|null;
 settled_at:string|null; discrepancy:string|null; reconciled_at:string|null;
 provider_status:string|null; provider_event_at:string|null; settled_basis:string|null;
 created_at:string; updated_at:string;
}
export interface PaymentEvent {id:string; kind:"created"|"imported"|"status"|"updated"|"provider"|"handoff"|"approval"; from_status:PaymentStatus|null; to_status:PaymentStatus|null; note:string|null; actor:string; created_at:string}
export interface PaymentTotals {currency:string; paid:string; open:string}
// room_member: in the vendor-payment Room (sees every request). delegated: an Agent is calling for this person.
// approver: a designated approver signed in personally, who can approve payments here.
export interface Viewer {actor:string; name:string|null; human:boolean; delegated:boolean; room_member:boolean; approver:boolean}
// usd_totals: paid and still open in one approximate USD figure (non-USD at ECB daily rates).
export interface UsdTotals {paid:string; open:string; converted:string[]; unconverted:string[]; rate_date:string; rate_source:"ecb"|"fixed"}
export interface RequesterFacet {id:string|null; name:string|null; n:number}
export interface PaymentList {payments:(Payment&{approval?:ApprovalState|null})[]; counts:Record<ListView,number>; totals:PaymentTotals[]; usd_totals?:UsdTotals; facets?:{requesters:RequesterFacet[]}; next_cursor:string|null}
export function instantLabel(value:string|null) {
 if (!value) return "";
 return new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
}
// The newest Airwallex receipt on a request, written by the webhook and the reconciliation.
const receiptWords: Record<string,string> = {IN_APPROVAL:"In approval",SCHEDULED:"Scheduled",PROCESSING:"Processing",SENT:"Sent",PAID:"Paid",FAILED:"Failed",RETURNED:"Returned",REVERSED:"Reversed",REJECTED:"Rejected",CANCELLED:"Cancelled"};
export function receiptLabel(status:string|null) {
 if (!status) return "";
 return receiptWords[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g," ");
}
// An instant shown as the Pacific calendar date, MM/DD/YY like the other list dates.
export function pacificShortDate(value:string|null) {
 if (!value) return "";
 return new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",month:"2-digit",day:"2-digit",year:"2-digit"}).format(new Date(value));
}
export const refLabel = (ref:number) => `VP-${String(ref).padStart(3,"0")}`;
export function money(amount:string|null, currency:string) {
 if (!amount) return `${currency} amount not set`;
 const value = Number(amount);
 return `${currency} ${new Intl.NumberFormat("en-US",{minimumFractionDigits:Number.isInteger(value)?0:2,maximumFractionDigits:2}).format(value)}`;
}
// Calendar dates (YYYY-MM-DD). Lists use MM/DD/YY; detail pages use a readable date.
export function shortDate(value:string|null) { if (!value) return ""; const [y,m,d] = value.split("-"); return `${m}/${d}/${y.slice(2)}`; }
export function longDate(value:string|null) {
 if (!value) return "";
 return new Intl.DateTimeFormat("en-US",{year:"numeric",month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(`${value}T12:00:00Z`));
}
// Where the App lives. The server answers this on every request (/api/me): a prebuilt release is
// installed into many Rooms, so the ids can never be fixed when the App is built.
export interface Place {workspace_id:string; room_id:string}
export type KylonHref = (place:Place) => string;
function kylonUrl(path:string) {
 const product = process.env.NEXT_PUBLIC_KYLON_PRODUCT_APP_URL ?? "https://app.kylon.io";
 return new URL(path, product).href;
}
export const threadUrl = (root:string):KylonHref => at => kylonUrl(`/workspaces/${at.workspace_id}/rooms/${at.room_id}/threads/${encodeURIComponent(root)}`);
export const fileUrl = (fileId:string):KylonHref => at => kylonUrl(`/preview/workspaces/${at.workspace_id}/files/${encodeURIComponent(fileId)}?room=${at.room_id}`);
export const messageUrl = (messageId:string, root:string):KylonHref => at => kylonUrl(`/workspaces/${at.workspace_id}/rooms/${at.room_id}/message/${encodeURIComponent(messageId)}?root=${encodeURIComponent(root)}`);
export const memberUrl = (userId:string):KylonHref => at => kylonUrl(`/workspaces/${at.workspace_id}/members/${encodeURIComponent(userId)}`);
