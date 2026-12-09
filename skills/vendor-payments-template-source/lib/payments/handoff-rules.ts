// Rules for handing a payment request to the Finance Agent. Shared by the server
// (sending) and the request page (showing the result). Never holds the intake address.
import type { PaymentStatus } from "@/lib/payments/schema";

export const FINANCE_AGENT_ID = process.env.FINANCE_AGENT_ID || "__FINANCE_AGENT_ID__";
export type HandoffKind = "created" | "resent";
export type HandoffState = "pending" | "sending" | "sent" | "failed" | "uncertain" | "suppressed";
export type HandoffError = "not_configured" | "rejected" | "server_error" | "no_response";
export interface Handoff {
 id: string; kind: HandoffKind; state: HandoffState; error: HandoffError | null; requested_by: string;
 last_http_status: number | null; created_at: string; attempted_at: string | null; delivered_at: string | null;
}

// New requests are no longer sent to the Finance Agent's intake Automation (disabled by default). The AP Agent
// takes requests in the payment's thread and asks designated approvers to approve with a card; that tap
// hands the payment to the Finance Agent. Kept as a function so the create path still records no handoff.
export function autoHandoff(_status: PaymentStatus, _callerId: string | null) {
 return false;
}
// A Room member can send any request that is not finished yet.
export const resendable = (status: PaymentStatus) => status !== "paid" && status !== "closed";

// What the Finance Agent's intake receives: ids only. The Finance Agent reads the request from this App and treats
// the delivery itself as untrusted.
export function handoffBody(h: { id: string; kind: HandoffKind; payment_id: string; ref_no: number }, appId: string, now = new Date()) {
 return {
  type: h.kind === "created" ? "payment_request.created" : "payment_request.resent",
  dispatch_id: h.id, payment_id: h.payment_id, ref_no: h.ref_no, app_id: appId, sent_at: now.toISOString(),
 };
}

// 2xx: the intake accepted it. 4xx: refused, nothing ran. Anything else may have arrived.
export function classifyResponse(status: number): { state: HandoffState; error: HandoffError | null } {
 if (status >= 200 && status < 300) return { state: "sent", error: null };
 if (status >= 400 && status < 500) return { state: "failed", error: "rejected" };
 return { state: "uncertain", error: "server_error" };
}

// Only an https address counts as configured.
export function intakeUrl(raw: string | undefined): URL | null {
 const value = raw?.trim();
 if (!value) return null;
 try { const url = new URL(value); return url.protocol === "https:" ? url : null; } catch { return null; }
}

export function handoffSummary(h: Handoff | null | undefined): { text: string; tone: "muted" | "ok" | "warn" } {
 if (!h) return { text: "Not sent to the Finance Agent yet.", tone: "muted" };
 if (h.state === "sent") return { text: h.kind === "created" ? "Sent to the Finance Agent when it was filed." : "Sent to the Finance Agent again.", tone: "ok" };
 if (h.state === "pending" || h.state === "sending") return { text: "Sending to the Finance Agent…", tone: "muted" };
 if (h.state === "suppressed") return { text: "Preview version: nothing is sent to the Finance Agent.", tone: "muted" };
 if (h.state === "uncertain") return { text: "Unconfirmed: it may not have reached the Finance Agent. Check the history for the Finance Agent's pickup before sending again.", tone: "warn" };
 if (h.error === "not_configured") return { text: "Not sent: the Finance Agent's intake is not set up yet.", tone: "warn" };
 return { text: `the Finance Agent's intake refused it${h.last_http_status ? ` (${h.last_http_status})` : ""}. Check with the Finance Agent, then send again.`, tone: "warn" };
}
