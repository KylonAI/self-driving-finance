// Who approves payments and how many approvals a payment needs. Shared by the server (which
// enforces it) and the pages (which show it). Pure functions: no database, no network.

function loadApprovers(): Record<string, string> {
 const raw = process.env.PAYMENT_APPROVERS_JSON;
 if (raw) {
  try {
   const parsed = JSON.parse(raw) as Record<string, unknown>;
   const clean: Record<string, string> = {};
   for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === "string" && k.trim() && v.trim()) clean[k.trim()] = v.trim();
   }
   if (Object.keys(clean).length > 0) return clean;
  } catch { /* fall back to template placeholders */ }
 }
 return {
  user_approver1: "Approver 1",
  user_approver2: "Approver 2",
 };
}

export const APPROVERS: Record<string, string> = loadApprovers();
export const isApprover = (userId: string | null | undefined) => !!userId && Object.hasOwn(APPROVERS, userId);

// Accounts Payable Agent hands approved bank/Airwallex payments to the Finance Agent.
export const AP_AGENT_ID = process.env.AP_AGENT_ID || "__AP_AGENT_ID__";

// Under USD 1,000 one approval is enough; USD 1,000 or more needs dual approval.
// Other currencies use a deliberately high USD value per unit so a foreign amount
// is never treated as smaller than it is; an unknown currency always needs dual approval.
export const ONE_APPROVAL_UNDER_USD = 1000;
const USD_CEILING: Record<string, number> = {
 USD: 1, EUR: 1.25, GBP: 1.45, CHF: 1.35, SGD: 0.85, CAD: 0.85, AUD: 0.8, NZD: 0.75, HKD: 0.14, CNY: 0.16,
 JPY: 0.0085, INR: 0.0135, BDT: 0.0095, PHP: 0.02, MYR: 0.25, THB: 0.033, IDR: 0.00007, KRW: 0.0009,
 AED: 0.28, BRL: 0.22, MXN: 0.06, TWD: 0.035, VND: 0.00005,
};
export function approvalsNeeded(amount: string | number, currency: string): 1 | 2 {
 const rate = USD_CEILING[currency.toUpperCase()];
 if (!rate) return 2;
 return Number(amount) * rate < ONE_APPROVAL_UNDER_USD ? 1 : 2;
}

export interface ApprovalRecord {
 id: string; approver_id: string; decision: "approve" | "reject"; reason: string | null;
 payee: string; amount: string; currency: string; paying_entity: string | null; rail: string | null;
 snapshot_sha: string; created_at: string;
 handoff_state: "pending" | "sending" | "sent" | "failed" | "suppressed" | null;
 handoff_message_id: string | null; handoff_thread_root_id: string | null; handoff_http_status: number | null; handoff_at: string | null;
}
export interface ApprovalState {
 needed: 1 | 2;
 approved_by: string[];
 waiting_for: string[];
 complete: boolean;
 rejected: ApprovalRecord | null;
 handoff: ApprovalRecord | null;
 records: ApprovalRecord[];
}

// records: oldest first. currentSha: the snapshot hash of the request as it is now.
export function approvalState(
 amount: string | null,
 currency: string,
 currentSha: string | null,
 records: ApprovalRecord[],
 approverIds: readonly string[] = Object.keys(APPROVERS),
): ApprovalState {
 const needed = amount ? approvalsNeeded(amount, currency) : 2;
 let lastReject: ApprovalRecord | null = null;
 for (const r of records) if (r.decision === "reject") lastReject = r;
 const counting = records.filter(r => r.decision === "approve" && currentSha !== null && r.snapshot_sha === currentSha
  && approverIds.includes(r.approver_id)
  && (!lastReject || r.created_at > lastReject.created_at));
 const approved_by = [...new Set(counting.map(r => r.approver_id))];
 const complete = needed === 1
  ? approverIds.length >= 1 && approved_by.length >= 1
  : approverIds.length >= 2 && approved_by.length >= 2;
 const waiting_for = complete ? [] : approverIds.filter(id => !approved_by.includes(id));
 const handoff = [...records].reverse().find(r => r.handoff_state !== null) ?? null;
 return { needed, approved_by, waiting_for, complete, rejected: lastReject, handoff, records };
}

// Posted in the payment thread as the approver's own message. AP Agent reads it; Finance Agent verifies against the record.
export function approvalMessage(input: { ref: string; payee: string; amount: string; entity: string | null; rail: string | null; approvalId: string; approvers: string[]; }) {
 const who = input.approvers.join(" and ");
 const details = [input.payee, input.amount, input.entity, input.rail].filter(Boolean).join(", ");
 return `Approved ${input.ref} (${details}) in Vendor Payments.${input.approvers.length > 1 ? ` Approved by ${who}.` : ""} Approval record ${input.approvalId}. AP Agent can proceed per policy.`;
}
export function rejectionMessage(input: { ref: string; payee: string; amount: string; reason: string; approvalId: string }) {
 return `Declined ${input.ref} (${input.payee}, ${input.amount}): ${input.reason}. Recorded in Vendor Payments (${input.approvalId}). AP Agent should notify the requester.`;
}
