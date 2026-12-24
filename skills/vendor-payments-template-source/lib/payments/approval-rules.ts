// Who approves payments and how many approvals a payment needs. Shared by the server (which
// enforces it) and the pages (which show it). Pure functions: no database, no network.

export interface ApprovalSettings {
 // False until someone names the approvers; nobody can approve before that.
 configured: boolean;
 // 0 while the settings still come from the environment.
 version: number;
 two_approvals_from_usd: number;
 // Workspace user id -> display name.
 approvers: Record<string, string>;
 // The Agent that hands approved bank/Airwallex payments to the Finance Agent.
 ap_agent_id: string | null;
}
export const DEFAULT_TWO_APPROVALS_FROM_USD = 1000;

// Used until settings are saved in the App (lib/payments/settings.ts).
export function environmentSettings(env: Record<string, string | undefined> = process.env): ApprovalSettings {
 const approvers: Record<string, string> = {};
 if (env.PAYMENT_APPROVERS_JSON) {
  try {
   for (const [k, v] of Object.entries(JSON.parse(env.PAYMENT_APPROVERS_JSON) as Record<string, unknown>)) {
    if (typeof v === "string" && k.trim() && v.trim()) approvers[k.trim()] = v.trim();
   }
  } catch { /* not configured */ }
 }
 const agent = env.AP_AGENT_ID;
 return { configured: Object.keys(approvers).length > 0, version: 0, two_approvals_from_usd: DEFAULT_TWO_APPROVALS_FROM_USD, approvers, ap_agent_id: agent && !agent.startsWith("__") ? agent : null };
}
export const isApprover = (settings: ApprovalSettings, userId: string | null | undefined) => !!userId && Object.hasOwn(settings.approvers, userId);

// Under the limit one approval is enough; from the limit up it needs dual approval.
// Other currencies use a deliberately high USD value per unit so a foreign amount
// is never treated as smaller than it is; an unknown currency always needs dual approval.
const USD_CEILING: Record<string, number> = {
 USD: 1, EUR: 1.25, GBP: 1.45, CHF: 1.35, SGD: 0.85, CAD: 0.85, AUD: 0.8, NZD: 0.75, HKD: 0.14, CNY: 0.16,
 JPY: 0.0085, INR: 0.0135, BDT: 0.0095, PHP: 0.02, MYR: 0.25, THB: 0.033, IDR: 0.00007, KRW: 0.0009,
 AED: 0.28, BRL: 0.22, MXN: 0.06, TWD: 0.035, VND: 0.00005,
};
export function approvalsNeeded(amount: string | number, currency: string, twoFromUsd: number): 1 | 2 {
 const rate = USD_CEILING[currency.toUpperCase()];
 if (!rate) return 2;
 return Number(amount) * rate < twoFromUsd ? 1 : 2;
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
 two_approvals_from_usd: number;
 // Names for the approver ids below, so the page needs no lookup of its own.
 names: Record<string, string>;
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
 settings: ApprovalSettings,
): ApprovalState {
 const needed = amount ? approvalsNeeded(amount, currency, settings.two_approvals_from_usd) : 2;
 const approverIds = Object.keys(settings.approvers);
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
 return { needed, two_approvals_from_usd: settings.two_approvals_from_usd, names: settings.approvers, approved_by, waiting_for, complete, rejected: lastReject, handoff, records };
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
