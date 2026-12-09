import "server-only";
import { queryRows } from "@/lib/db";

const WORKSPACE = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const ROOM = process.env.KYLON_ROOM_ID || "__VENDOR_PAYMENT_ROOM_ID__";
const APP = process.env.KYLON_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";
const RECIPIENT = process.env.AP_REMINDER_USER_ID || "__AP_REMINDER_USER_ID__";

function configured(v: string) {
 return Boolean(v && !v.startsWith("__"));
}

// Never accept recipient, destination, content, or record name from a retry request.
// Unknown environment is fail-closed. Preview submissions cannot notify the live Room.
function liveEnvironment() {
 return (
  process.env.VERCEL_ENV === "production" &&
  configured(WORKSPACE) &&
  configured(ROOM) &&
  configured(APP) &&
  configured(RECIPIENT)
 );
}
export function safeName(name: string) {
 return name.replace(/[\r\n\x00-\x1f\x7f]/g, " ").replace(/@/g, "＠")
  .replace(/([\\`*_{}\[\]()<>#!|~])/g, "\\$1").slice(0, 700);
}
async function updateState(id: string, state: string, status: number | null = null, messageId: string | null = null) {
 await queryRows(`UPDATE vendor_submission_reminders SET state=?,last_http_status=?,message_id=?,
 delivered_at=CASE WHEN ?='sent' THEN now() ELSE delivered_at END WHERE submission_id=? RETURNING submission_id`,
 [state, status, messageId, state, id]);
}
export async function reminderStatus(id: string) {
 const rows = await queryRows(`SELECT state,message_id,last_http_status,attempts,attempted_at,delivered_at
 FROM vendor_submission_reminders WHERE submission_id=?`, [id]);
 return rows[0] ?? { state: "not_scheduled" };
}

export async function deliverSubmissionReminder(id: string, retry = false) {
 if (!liveEnvironment()) {
  await queryRows("UPDATE vendor_submission_reminders SET state='suppressed' WHERE submission_id=? AND state='pending' RETURNING submission_id", [id]);
  return reminderStatus(id);
 }
 const base = process.env.KYLON_API_BASE, token = process.env.KYLON_API_TOKEN;
 if (!base || !token) {
  await queryRows("UPDATE vendor_submission_reminders SET state='failed' WHERE submission_id=? AND state='pending' RETURNING submission_id", [id]);
  console.warn("vendor_reminder_configuration_unavailable");
  return reminderStatus(id);
 }
 // Preflight membership before claiming/sending; no sensitive payload is logged.
 try {
  const members = await fetch(`${base}/workspaces/${WORKSPACE}/rooms/${ROOM}/members`, {
   headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  const body = members.ok ? await members.json() : null;
  if (!members.ok || !Array.isArray(body?.members) || !body.members.some((m: { userId?: string }) => m.userId === RECIPIENT)) {
   console.warn("vendor_reminder_recipient_check_failed", { status: members.status });
   await queryRows("UPDATE vendor_submission_reminders SET state='failed',last_http_status=? WHERE submission_id=? AND state IN ('pending','failed') RETURNING submission_id", [members.status, id]);
   return reminderStatus(id);
  }
 } catch {
  console.warn("vendor_reminder_recipient_check_unavailable");
  await queryRows("UPDATE vendor_submission_reminders SET state='failed' WHERE submission_id=? AND state IN ('pending','failed') RETURNING submission_id", [id]);
  return reminderStatus(id);
 }
 // Atomic claim: two concurrent retries cannot both post; completed/ambiguous sends never replay.
 const claim = await queryRows(`UPDATE vendor_submission_reminders SET state='sending',attempts=attempts+1,attempted_at=now()
 WHERE submission_id=? AND state=? RETURNING submission_id`, [id, retry ? "failed" : "pending"]);
 if (!claim.length) return reminderStatus(id);
 const rows = await queryRows("SELECT legal_name FROM vendor_submissions WHERE id=?", [id]);
 if (!rows[0]) { await updateState(id, "failed"); return reminderStatus(id); }
 const mention = `@${RECIPIENT}`;
 const link = `/workspaces/${WORKSPACE}/rooms/${ROOM}/apps/${APP}/p/inbox/${encodeURIComponent(id)}`;
 const content = `${mention} New vendor payment details submitted: ${safeName(String(rows[0].legal_name))}. Pending verification, [view submission](${link}).`;
 try {
  const response = await fetch(`${base}/workspaces/${WORKSPACE}/rooms/${ROOM}/messages`, {
   method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
   body: JSON.stringify({ content, mentions: [{ userId: RECIPIENT, offset: 0, length: mention.length }] }),
   cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
   await updateState(id, response.status >= 400 && response.status < 500 ? "failed" : "uncertain", response.status);
   console.warn("vendor_reminder_delivery_failed", { status: response.status });
   return reminderStatus(id);
  }
  const receipt = await response.json();
  const messageId = receipt.message?.id ?? receipt.result?.message?.id;
  if (typeof messageId !== "string" || !messageId) {
   await updateState(id, "uncertain", response.status);
   console.warn("vendor_reminder_receipt_missing");
   return reminderStatus(id);
  }
  await updateState(id, "sent", response.status, messageId);
 } catch {
  try { await updateState(id, "uncertain"); } catch { /* leave as sending to block blind replay */ }
  console.warn("vendor_reminder_delivery_uncertain");
 }
 return reminderStatus(id);
}

// Submission receipt is independent of notification delivery. The ledger survives failure.
export async function attemptSubmissionReminder(id: string) {
 try { await deliverSubmissionReminder(id); } catch { console.warn("vendor_reminder_incomplete"); }
}
