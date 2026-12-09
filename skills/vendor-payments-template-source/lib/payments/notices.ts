import "server-only";
import { queryRows } from "@/lib/db";
import { safeName } from "@/lib/vendor/reminders";
import { money, refLabel } from "@/lib/payments/schema";

const WORKSPACE = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const ROOM = process.env.KYLON_ROOM_ID || "__VENDOR_PAYMENT_ROOM_ID__";
const APP = process.env.KYLON_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";

// Same rules as vendor submission reminders: unknown environments stay silent, preview
// requests never post to the live Room, one claim per request, uncertain sends are not repeated.
function liveEnvironment() {
 return process.env.VERCEL_ENV === "production" && !WORKSPACE.startsWith("__") && !ROOM.startsWith("__") && !APP.startsWith("__");
}
async function setState(id: string, state: string, status: number | null = null, messageId: string | null = null) {
 await queryRows(`UPDATE payment_request_notices SET state = ?, last_http_status = ?, message_id = ?,
  delivered_at = CASE WHEN ? = 'sent' THEN now() ELSE delivered_at END WHERE payment_id = ? RETURNING payment_id`, [state, status, messageId, state, id]);
}

// Posts "new request from outside the Room" to vendor-payment. Never throws: the request is saved either way.
export async function notifyOutsideRequest(id: string, requesterName: string | null) {
 try {
  if (!liveEnvironment()) { await queryRows("UPDATE payment_request_notices SET state = 'suppressed' WHERE payment_id = ? AND state = 'pending' RETURNING payment_id", [id]); return; }
  const base = process.env.KYLON_API_BASE, token = process.env.KYLON_API_TOKEN;
  if (!base || !token) { await setState(id, "failed"); console.warn("payment_notice_configuration_unavailable"); return; }
  const claim = await queryRows("UPDATE payment_request_notices SET state = 'sending', attempts = attempts + 1, attempted_at = now() WHERE payment_id = ? AND state = 'pending' RETURNING payment_id", [id]);
  if (!claim.length) return;
  const [p] = await queryRows("SELECT ref_no, payee, amount::text AS amount, currency FROM payment_requests WHERE id = ?", [id]);
  if (!p) { await setState(id, "failed"); return; }
  const link = `/workspaces/${WORKSPACE}/rooms/${ROOM}/apps/${APP}/p/payments/${encodeURIComponent(id)}`;
  const who = requesterName ? safeName(requesterName) : "a colleague outside this Room";
  const content = `New payment request ${refLabel(Number(p.ref_no))}: ${safeName(String(p.payee))}, ${money(p.amount as string | null, String(p.currency))}, submitted by ${who}. Pending review, [view request](${link}).`;
  try {
   const response = await fetch(`${base}/workspaces/${WORKSPACE}/rooms/${ROOM}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content }), cache: "no-store", signal: AbortSignal.timeout(8000) });
   if (!response.ok) {
    // 4xx proves rejection; anything else may have posted, so it is left for a person to check.
    await setState(id, response.status >= 400 && response.status < 500 ? "failed" : "uncertain", response.status);
    console.warn("payment_notice_delivery_failed", { status: response.status });
    return;
   }
   const receipt = await response.json();
   const messageId = receipt.message?.id ?? receipt.result?.message?.id;
   if (typeof messageId !== "string" || !messageId) { await setState(id, "uncertain", response.status); console.warn("payment_notice_receipt_missing"); }
   else await setState(id, "sent", response.status, messageId);
  } catch {
   try { await setState(id, "uncertain"); } catch { /* 'sending' also blocks a repeat */ }
   console.warn("payment_notice_delivery_uncertain");
  }
 } catch { console.warn("payment_notice_incomplete"); }
}
