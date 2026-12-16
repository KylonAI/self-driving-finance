import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { queryRows, type DbParam } from "@/lib/db";
import { decodeDatabaseInstant } from "@/lib/time/adapters/database";
import { HttpError, type PaymentViewer } from "@/lib/vendor/auth";
import { entityLabels, money, refLabel, statusLabels, type Entity, type Payment } from "@/lib/payments/schema";
import { approvalMessage, approvalState, isApprover, rejectionMessage, type ApprovalRecord, type ApprovalSettings, type ApprovalState } from "@/lib/payments/approval-rules";
import { getPayment } from "@/lib/payments/server";
import { approvalSettings } from "@/lib/payments/settings";

const WORKSPACE = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const ROOM = process.env.KYLON_ROOM_ID || "__VENDOR_PAYMENT_ROOM_ID__";
const APP = process.env.KYLON_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";

// Only the live App posts approvals to the AP Agent. Previews record them as suppressed, so trying
// the buttons there can never start a real payment.
function liveEnvironment() {
 return process.env.VERCEL_ENV === "production" && !WORKSPACE.startsWith("__") && !ROOM.startsWith("__") && !APP.startsWith("__");
}

const newApprovalId = () => `apr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
const newEventId = () => `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

// What an approval covers. Changing any of these after approval needs a new approval.
type Snapshot = { payee: string; amount: string; currency: string; paying_entity: string | null; rail: string | null };
export function snapshotOf(p: Pick<Payment, "payee" | "amount" | "currency" | "paying_entity" | "rail">): Snapshot | null {
 if (!p.amount) return null;
 return { payee: p.payee, amount: Number(p.amount).toFixed(2), currency: p.currency, paying_entity: p.paying_entity ?? null, rail: p.rail ?? null };
}
export function snapshotSha(s: Snapshot) {
 return createHash("sha256").update(JSON.stringify([s.payee, s.amount, s.currency, s.paying_entity, s.rail])).digest("hex");
}
export const SNAPSHOT_FIELDS = ["payee", "amount", "currency", "paying_entity", "rail"] as const;

const COLUMNS = `id, payment_id, approver_id, decision, reason, payee, amount::text AS amount, currency, paying_entity, rail, snapshot_sha, created_at,
 handoff_state, handoff_message_id, handoff_thread_root_id, handoff_http_status, handoff_at`;
const instant = (value: unknown) => { const d = decodeDatabaseInstant(value instanceof Date ? value.toISOString() : value); return d.ok ? d.value : null; };
function normalize(row: Record<string, unknown>): ApprovalRecord & { payment_id: string } {
 return { ...row, created_at: instant(row.created_at) as string, handoff_at: instant(row.handoff_at),
  handoff_http_status: row.handoff_http_status === null || row.handoff_http_status === undefined ? null : Number(row.handoff_http_status) } as ApprovalRecord & { payment_id: string };
}

export async function approvalRecords(paymentIds: string[]): Promise<Map<string, ApprovalRecord[]>> {
 const out = new Map<string, ApprovalRecord[]>();
 if (!paymentIds.length) return out;
 const rows = await queryRows(`SELECT ${COLUMNS} FROM payment_approvals WHERE payment_id IN (${paymentIds.map(() => "?").join(",")}) ORDER BY created_at, id`, paymentIds);
 for (const row of rows.map(normalize)) {
  const list = out.get(row.payment_id) ?? [];
  list.push(row);
  out.set(row.payment_id, list);
 }
 return out;
}
export function stateOf(p: Payment, records: ApprovalRecord[], settings: ApprovalSettings): ApprovalState {
 const snap = snapshotOf(p);
 return approvalState(p.amount, p.currency, snap ? snapshotSha(snap) : null, records, settings);
}
// Approval progress for the requests that are, or were just, waiting for approval.
export async function approvalStates(payments: Payment[]): Promise<Map<string, ApprovalState>> {
 const relevant = payments.filter(p => p.status === "awaiting_approval" || p.status === "approved");
 if (!relevant.length) return new Map();
 const [records, settings] = await Promise.all([approvalRecords(relevant.map(p => p.id)), approvalSettings()]);
 return new Map(relevant.map(p => [p.id, stateOf(p, records.get(p.id) ?? [], settings)]));
}

async function approverOnly(viewer: PaymentViewer): Promise<ApprovalSettings> {
 const settings = await approvalSettings();
 if (!settings.configured) throw new HttpError(403, "No approvers are set yet. Set them in the App's approval settings first.");
 if (!viewer.human || viewer.delegated || !isApprover(settings, viewer.actor)) throw new HttpError(403, "Only designated approvers can approve or reject payments, and only in the App itself.");
 return settings;
}
function onlyFields(input: Record<string, unknown>, allowed: string[]) {
 const unknown = Object.keys(input).filter(k => !allowed.includes(k));
 if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown.join(", ")}.`);
}
function shortText(value: unknown, key: string, max: number, required: boolean) {
 if (value === undefined || value === null || value === "") { if (required) throw new HttpError(400, `${key} is required.`); return null; }
 if (typeof value !== "string") throw new HttpError(400, `${key} must be text.`);
 const v = value.trim();
 if (!v) { if (required) throw new HttpError(400, `${key} is required.`); return null; }
 if (v.length > max) throw new HttpError(400, `${key} is too long.`);
 return v;
}
// The request the approver looked at must still be the request in the database.
async function loadForDecision(viewer: PaymentViewer, id: string, input: Record<string, unknown>) {
 const settings = await approverOnly(viewer);
 const found = await getPayment(id);
 if (!found) throw new HttpError(404, "Payment request not found.");
 const p = found.payment;
 const ref = refLabel(p.ref_no);
 if (typeof input.expected_updated_at !== "string" || input.expected_updated_at !== p.updated_at) throw new HttpError(409, `${ref} changed since you opened it. Reload and check it again; nothing was recorded.`);
 if (p.status !== "awaiting_approval") throw new HttpError(409, `${ref} is ${statusLabels[p.status]}, not waiting for approval; nothing was recorded.`);
 if (p.airwallex_transfer_id) throw new HttpError(409, `${ref} is already linked to an Airwallex transfer; nothing was recorded.`);
 const snap = snapshotOf(p);
 if (!snap) throw new HttpError(409, `${ref} has no amount yet; nothing was recorded.`);
 return { p, ref, snap, sha: snapshotSha(snap), settings };
}
// Matches the request row only while it still has exactly these details.
const SAME_DETAILS = "p.payee = ? AND p.amount = ?::numeric AND p.currency = ? AND p.paying_entity IS NOT DISTINCT FROM ? AND p.rail IS NOT DISTINCT FROM ?";
const detailParams = (s: Snapshot): DbParam[] => [s.payee, s.amount, s.currency, s.paying_entity, s.rail];
const describe = (p: Payment, s: Snapshot) => ({ payee: p.payee, amount: money(s.amount, s.currency), entity: p.paying_entity ? entityLabels[p.paying_entity as Entity] : null, rail: p.rail });

export async function approvePayment(request: Request, viewer: PaymentViewer, actorLabel: string, id: string, input: Record<string, unknown>) {
 onlyFields(input, ["expected_updated_at", "note"]);
 const note = shortText(input.note, "Note", 1000, false);
 const { p, ref, snap, sha, settings } = await loadForDecision(viewer, id, input);
 const approvalId = newApprovalId();
 let inserted: Record<string, unknown>[];
 try {
  inserted = await queryRows(`INSERT INTO payment_approvals (id, payment_id, approver_id, decision, payee, amount, currency, paying_entity, rail, snapshot_sha)
   SELECT ?, p.id, ?, 'approve', p.payee, p.amount, p.currency, p.paying_entity, p.rail, ? FROM payment_requests p
   WHERE p.id = ? AND p.status = 'awaiting_approval' AND p.airwallex_transfer_id IS NULL AND ${SAME_DETAILS} RETURNING id`,
   [approvalId, viewer.actor, sha, id, ...detailParams(snap)]);
 } catch (error) {
  if ((error as { code?: string })?.code === "23505") throw new HttpError(409, `You already approved ${ref} with these details.`);
  throw error;
 }
 if (!inserted.length) throw new HttpError(409, `${ref} changed while you were approving it. Reload and check it again; nothing was recorded.`);
 const records = (await approvalRecords([id])).get(id) ?? [];
 const state = approvalState(p.amount, p.currency, sha, records, settings);
 const name = settings.approvers[viewer.actor];
 if (!state.complete) {
  const waiting = state.waiting_for.map(w => settings.approvers[w]).join(" and ");
  await queryRows(`INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor) VALUES (?, ?, 'approval', 'awaiting_approval', 'awaiting_approval', ?, ?) RETURNING id`,
   [newEventId(), id, [`Approved by ${name} in Vendor Payments (${state.approved_by.length} of ${state.needed}); waiting for ${waiting}`, note].filter(Boolean).join(". "), actorLabel]);
  return { completed: false, state };
 }
 const text = approvalMessage({ ref, ...describe(p, snap), approvalId, approvers: state.approved_by.map(a => settings.approvers[a]) });
 // Only under the settings it was judged by: a limit or approver changed meanwhile means judging again.
 // Exactly one approval moves the request to Approved, even if two approvers finish at once.
 const done = await queryRows(`WITH upd AS (UPDATE payment_requests p SET status = 'approved', next_step = ?, updated_by = ?, updated_at = now()
    WHERE p.id = ? AND p.status = 'awaiting_approval' AND p.airwallex_transfer_id IS NULL AND ${SAME_DETAILS} AND COALESCE((SELECT version FROM approval_settings WHERE id = 1), 0) = ?::int RETURNING p.id, p.thread_root_id),
   apr AS (UPDATE payment_approvals a SET handoff_state = 'pending', handoff_text = ?, handoff_thread_root_id = (SELECT thread_root_id FROM upd) WHERE a.id = ? AND EXISTS (SELECT 1 FROM upd) RETURNING a.id)
  INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor)
  SELECT ?, upd.id, 'approval', 'awaiting_approval', 'approved', ?, ? FROM upd RETURNING payment_id`,
  [`Approved in Vendor Payments by ${state.approved_by.map(a => settings.approvers[a]).join(" and ")}; AP Agent hands it to the Finance Agent.`, actorLabel, id, ...detailParams(snap), settings.version,
   text, approvalId, newEventId(), [`Approved by ${name} in Vendor Payments (${state.approved_by.length} of ${state.needed})`, note].filter(Boolean).join(". "), actorLabel]);
 if (!done.length) return { completed: false, state };
 await deliverApprovalHandoff(request, approvalId);
 return { completed: true, state };
}

export async function rejectPayment(request: Request, viewer: PaymentViewer, actorLabel: string, id: string, input: Record<string, unknown>) {
 onlyFields(input, ["expected_updated_at", "reason"]);
 const reason = shortText(input.reason, "Reason", 1000, true)!;
 const { p, ref, snap, sha, settings } = await loadForDecision(viewer, id, input);
 const approvalId = newApprovalId();
 const name = settings.approvers[viewer.actor];
 const text = rejectionMessage({ ref, payee: p.payee, amount: money(snap.amount, snap.currency), reason, approvalId });
 const rows = await queryRows(`WITH upd AS (UPDATE payment_requests p SET status = 'needs_info', next_step = ?, updated_by = ?, updated_at = now()
    WHERE p.id = ? AND p.status = 'awaiting_approval' AND p.airwallex_transfer_id IS NULL AND ${SAME_DETAILS} RETURNING p.id, p.thread_root_id),
   ins AS (INSERT INTO payment_approvals (id, payment_id, approver_id, decision, reason, payee, amount, currency, paying_entity, rail, snapshot_sha, handoff_state, handoff_text, handoff_thread_root_id)
    SELECT ?, upd.id, ?, 'reject', ?, ?, ?::numeric, ?, ?, ?, ?, 'pending', ?, upd.thread_root_id FROM upd RETURNING id)
  INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor)
  SELECT ?, upd.id, 'approval', 'awaiting_approval', 'needs_info', ?, ? FROM upd RETURNING payment_id`,
  [`Not approved by ${name}: ${reason}`, actorLabel, id, ...detailParams(snap),
   approvalId, viewer.actor, reason, ...detailParams(snap), sha, text,
   newEventId(), `Not approved by ${name} in Vendor Payments: ${reason}`, actorLabel]);
 if (!rows.length) throw new HttpError(409, `${ref} changed while you were deciding. Reload and check it again; nothing was recorded.`);
 await deliverApprovalHandoff(request, approvalId);
}

// Posts the approval (or rejection) in the payment's thread as the approver's own message and
// wakes the AP Agent, through Kylon's App handoff route with the approver's session. Kylon makes the
// same request id idempotent, so retrying after a failure never posts twice. Never throws.
export async function deliverApprovalHandoff(request: Request, approvalId: string) {
 try {
  const [row] = await queryRows(`SELECT a.id, a.payment_id, a.handoff_text, a.handoff_thread_root_id FROM payment_approvals a WHERE a.id = ? AND a.handoff_text IS NOT NULL`, [approvalId]);
  if (!row) return;
  const agentId = (await approvalSettings()).ap_agent_id;
  if (!liveEnvironment() || !agentId) {
   await queryRows("UPDATE payment_approvals SET handoff_state = 'suppressed', handoff_at = now() WHERE id = ? AND handoff_state = 'pending' RETURNING id", [approvalId]);
   return;
  }
  const base = (process.env.KYLON_API_BASE ?? process.env.P2_API_BASE ?? "").replace(/\/+$/, "");
  const cookie = request.headers.get("cookie");
  const claim = await queryRows(`UPDATE payment_approvals SET handoff_state = 'sending', handoff_attempts = handoff_attempts + 1, handoff_at = now()
   WHERE id = ? AND (handoff_state IN ('pending','failed') OR (handoff_state = 'sending' AND handoff_at < now() - interval '2 minutes')) RETURNING id`, [approvalId]);
  if (!claim.length) return;
  if (!base || !cookie) {
   await queryRows("UPDATE payment_approvals SET handoff_state = 'failed', handoff_http_status = NULL WHERE id = ? RETURNING id", [approvalId]);
   console.warn("approval_handoff_unavailable", { session: !!cookie, base: !!base });
   return;
  }
  const thread = typeof row.handoff_thread_root_id === "string" ? row.handoff_thread_root_id : null;
  try {
   const response = await fetch(`${base}/api/build-apps/${APP}/actions/room/agent-tasks`, {
    method: "POST", headers: { cookie, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ client_request_id: approvalId, agent_id: agentId, text: row.handoff_text, ...(thread ? { thread_root_id: thread } : {}) }),
    cache: "no-store", signal: AbortSignal.timeout(10000),
   });
   if (!response.ok) {
    await queryRows("UPDATE payment_approvals SET handoff_state = 'failed', handoff_http_status = ? WHERE id = ? RETURNING id", [response.status, approvalId]);
    console.warn("approval_handoff_refused", { status: response.status });
    return;
   }
   const body = await response.json().catch(() => ({})) as { message_id?: unknown; thread_root_id?: unknown };
   const messageId = typeof body.message_id === "string" ? body.message_id : null;
   const rootId = typeof body.thread_root_id === "string" ? body.thread_root_id : thread;
   await queryRows(`UPDATE payment_approvals SET handoff_state = 'sent', handoff_message_id = ?, handoff_thread_root_id = ?, handoff_http_status = ? WHERE id = ? RETURNING id`, [messageId, rootId, response.status, approvalId]);
   // A request without a thread gets the one the approval started.
   if (rootId) await queryRows("UPDATE payment_requests SET thread_root_id = ? WHERE id = ? AND thread_root_id IS NULL RETURNING id", [rootId, row.payment_id as string]);
  } catch {
   await queryRows("UPDATE payment_approvals SET handoff_state = 'failed', handoff_http_status = NULL WHERE id = ? RETURNING id", [approvalId]);
   console.warn("approval_handoff_no_response");
  }
 } catch { console.warn("approval_handoff_incomplete"); }
}

// Posts a failed approval again. Only the person who approved can, so the message stays theirs.
export async function retryApprovalHandoff(request: Request, viewer: PaymentViewer, id: string) {
 const settings = await approverOnly(viewer);
 const [row] = await queryRows(`SELECT id, approver_id, handoff_state FROM payment_approvals WHERE payment_id = ? AND handoff_state IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1`, [id]);
 if (!row) throw new HttpError(404, "Nothing to send for this request.");
 if (row.approver_id !== viewer.actor) throw new HttpError(403, `Only ${settings.approvers[String(row.approver_id)] ?? "the approver"} can send this approval again.`);
 if (!["failed", "pending", "sending"].includes(String(row.handoff_state))) throw new HttpError(409, row.handoff_state === "sent" ? "Already posted in the thread." : "This version does not post approvals.");
 await deliverApprovalHandoff(request, String(row.id));
}
