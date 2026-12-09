import "server-only";
import { randomUUID } from "node:crypto";
import { queryRows } from "@/lib/db";
import { HttpError } from "@/lib/vendor/auth";
import { refLabel } from "@/lib/payments/schema";
import { classifyResponse, handoffBody, intakeUrl, type Handoff, type HandoffKind } from "@/lib/payments/handoff-rules";

const WORKSPACE = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const ROOM = process.env.KYLON_ROOM_ID || "__VENDOR_PAYMENT_ROOM_ID__";
const APP = process.env.KYLON_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";

export const newHandoffId = () => `dsp_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

// Same rules as the Room notices: only the live App sends; previews record the attempt as
// suppressed. The intake address (FIN_INTAKE_WEBHOOK_URL) is a secret: never log or return it.
function liveEnvironment() {
 return process.env.VERCEL_ENV === "production" && !WORKSPACE.startsWith("__") && !ROOM.startsWith("__") && !APP.startsWith("__");
}
export function handoffReadiness(): "live" | "preview" | "not_configured" {
 if (!liveEnvironment()) return "preview";
 return intakeUrl(process.env.FIN_INTAKE_WEBHOOK_URL) ? "live" : "not_configured";
}

const HANDOFF_COLUMNS = "id, kind, state, error, requested_by, last_http_status, created_at, attempted_at, delivered_at";
const iso = (value: unknown) => value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value);
function normalize(row: Record<string, unknown>): Handoff {
 return { ...row, last_http_status: row.last_http_status === null ? null : Number(row.last_http_status),
  created_at: iso(row.created_at) as string, attempted_at: iso(row.attempted_at), delivered_at: iso(row.delivered_at) } as Handoff;
}
export async function latestHandoff(paymentId: string): Promise<Handoff | null> {
 const [row] = await queryRows(`SELECT ${HANDOFF_COLUMNS} FROM payment_request_handoffs WHERE payment_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`, [paymentId]);
 return row ? normalize(row) : null;
}

// An explicit send by a Room member. The database allows one send in flight per request, so
// two clicks cannot both start one; a send stuck for ten minutes is marked unconfirmed first.
export async function queueResend(paymentId: string, actorLabel: string): Promise<string> {
 await queryRows(`UPDATE payment_request_handoffs SET state = 'uncertain', error = 'no_response'
  WHERE payment_id = ? AND state IN ('pending','sending') AND created_at <= now() - interval '10 minutes' RETURNING id`, [paymentId]);
 const id = newHandoffId();
 let rows: Record<string, unknown>[];
 try {
  rows = await queryRows(`INSERT INTO payment_request_handoffs (id, payment_id, kind, requested_by)
   SELECT ?, p.id, 'resent', ? FROM payment_requests p
   WHERE p.id = ? AND p.status NOT IN ('paid','closed')
    AND NOT EXISTS (SELECT 1 FROM payment_request_handoffs h WHERE h.payment_id = p.id AND h.state = 'sent' AND h.delivered_at > now() - interval '1 minute')
   RETURNING id`, [id, actorLabel, paymentId]);
 } catch (error) {
  if ((error as { code?: string })?.code === "23505") rows = [];
  else throw error;
 }
 if (rows.length) return id;
 const [p] = await queryRows("SELECT ref_no, status FROM payment_requests WHERE id = ?", [paymentId]);
 if (!p) throw new HttpError(404, "Payment request not found.");
 if (p.status === "paid" || p.status === "closed") throw new HttpError(409, `${refLabel(Number(p.ref_no))} is ${p.status}; there is nothing for finance to pick up. Nothing was sent.`);
 throw new HttpError(409, `${refLabel(Number(p.ref_no))} was just sent to the Finance Agent, or a send is still in progress. Nothing was sent again.`);
}

// Sends one queued handoff to the Finance Agent's intake. Never throws: the request is saved either way,
// and the outcome stays on the handoff for the request page.
export async function deliverHandoff(id: string, actorLabel: string) {
 try {
  if (!liveEnvironment()) { await queryRows("UPDATE payment_request_handoffs SET state = 'suppressed' WHERE id = ? AND state = 'pending' RETURNING id", [id]); return; }
  const url = intakeUrl(process.env.FIN_INTAKE_WEBHOOK_URL);
  if (!url) {
   await queryRows("UPDATE payment_request_handoffs SET state = 'failed', error = 'not_configured' WHERE id = ? AND state = 'pending' RETURNING id", [id]);
   console.warn("payment_handoff_not_configured");
   return;
  }
  const [claim] = await queryRows(`UPDATE payment_request_handoffs h SET state = 'sending', attempts = attempts + 1, attempted_at = now()
   FROM payment_requests p WHERE h.id = ? AND h.state = 'pending' AND p.id = h.payment_id RETURNING h.payment_id, h.kind, p.ref_no`, [id]);
  if (!claim) return;
  const body = handoffBody({ id, kind: claim.kind as HandoffKind, payment_id: String(claim.payment_id), ref_no: Number(claim.ref_no) }, APP);
  try {
   const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
   const outcome = classifyResponse(response.status);
   if (outcome.state === "sent") {
    // The send and its history entry are recorded together.
    await queryRows(`WITH upd AS (UPDATE payment_request_handoffs SET state = 'sent', last_http_status = ?, delivered_at = now() WHERE id = ? AND state = 'sending' RETURNING payment_id)
     INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor)
     SELECT ?, p.id, 'handoff', p.status, p.status, ?, ? FROM upd JOIN payment_requests p ON p.id = upd.payment_id RETURNING payment_id`,
     [response.status, id, `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      claim.kind === "created" ? "Sent to the Finance Agent automatically when the request was filed." : "Sent to the Finance Agent again from the request page.", actorLabel]);
   } else {
    await queryRows("UPDATE payment_request_handoffs SET state = ?, error = ?, last_http_status = ? WHERE id = ? AND state = 'sending' RETURNING id", [outcome.state, outcome.error, response.status, id]);
    console.warn("payment_handoff_delivery_failed", { status: response.status });
   }
  } catch {
   // No answer: it may still have arrived, so it is never repeated automatically.
   try { await queryRows("UPDATE payment_request_handoffs SET state = 'uncertain', error = 'no_response' WHERE id = ? AND state = 'sending' RETURNING id", [id]); } catch { /* 'sending' also blocks a repeat */ }
   console.warn("payment_handoff_delivery_uncertain");
  }
 } catch { console.warn("payment_handoff_incomplete"); }
}
