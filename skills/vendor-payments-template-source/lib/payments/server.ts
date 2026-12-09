import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { queryRows, type DbParam } from "@/lib/db";
import { dateToDateOnly, decodeInstant } from "@/lib/time";
import { decodeDatabaseInstant } from "@/lib/time/adapters/database";
import { HttpError, type PaymentViewer } from "@/lib/vendor/auth";
import { categories, entities, listViews, openStatuses, paymentStatuses, refLabel, type ListView, type Payment, type PaymentEvent, type PaymentStatus } from "@/lib/payments/schema";
import { autoHandoff } from "@/lib/payments/handoff-rules";
import { newHandoffId } from "@/lib/payments/handoff";

// Dates are read as text so the server time zone can never shift a calendar date.
const COLUMNS = `p.id,p.ref_no,p.payee,p.purpose,p.category,p.amount::text AS amount,p.currency,p.status,p.next_step,
 p.requester_id,p.requester_name,p.requested_on::text AS requested_on,p.due_on::text AS due_on,p.paying_entity,p.rail,
 p.provider_ref,p.invoice_number,p.invoice_file_id,p.payment_note,p.sent_on::text AS sent_on,p.paid_on::text AS paid_on,
 p.thread_root_id,p.submission_id,vs.legal_name AS submission_name,vs.invoice_name AS submission_invoice_name,p.created_by,p.updated_by,p.created_at,p.updated_at,
 p.airwallex_transfer_id,p.amount_sent::text AS amount_sent,p.amount_sent_currency,p.fee::text AS fee,p.fee_currency,p.settled_at,p.discrepancy,p.reconciled_at,
 p.provider_status,p.provider_event_at,p.settled_basis,p.issued_on::text AS issued_on,p.invoice_name,p.invoice_type,p.invoice_sha256,p.requested_via`;
const FROM = "FROM payment_requests p LEFT JOIN vendor_submissions vs ON vs.id = p.submission_id";
const OPEN_SQL = openStatuses.map(s => `'${s}'`).join(",");
const PAGE = 50;
// Dates the team records without a time follow Pacific time, like the backfilled history.
export const PAYMENT_TIME_ZONE = "America/Los_Angeles";

function normalize(row: Record<string, unknown>): Payment {
 const out = { ...row } as Record<string, unknown>;
 for (const key of ["created_at", "updated_at", "settled_at", "reconciled_at", "provider_event_at"]) { const decoded = decodeDatabaseInstant(out[key] instanceof Date ? (out[key] as Date).toISOString() : out[key]); out[key] = decoded.ok ? decoded.value : null; }
 out.ref_no = Number(out.ref_no);
 return out as unknown as Payment;
}

function viewWhere(view: ListView) {
 if (view === "open") return `p.status IN (${OPEN_SQL})`;
 if (view === "approval") return "p.status = 'awaiting_approval'";
 if (view === "paid") return "p.status = 'paid'";
 if (view === "closed") return "p.status = 'closed'";
 if (view === "mismatch") return "p.discrepancy IS NOT NULL";
 return "TRUE";
}

export async function listPayments(options: { view: ListView; q: string; cursor: number; submission: string | null; transfer: string | null; requester?: string | null; who?: string | null; category?: string | null; entity?: string | null }) {
 const params: DbParam[] = [];
 let filter = "TRUE";
 if (options.q) {
  filter += " AND (p.payee ILIKE ? OR p.purpose ILIKE ? OR p.invoice_number ILIKE ? OR p.provider_ref ILIKE ? OR p.requester_name ILIKE ?)";
  const like = `%${options.q.replace(/[\\%_]/g, c => `\\${c}`)}%`;
  params.push(like, like, like, like, like);
 }
 if (options.submission) { filter += " AND p.submission_id = ?"; params.push(options.submission); }
 if (options.transfer) { filter += " AND p.airwallex_transfer_id = ?"; params.push(options.transfer); }
 // People outside the vendor-payment Room only ever see the requests they filed.
 if (options.requester) { filter += " AND p.requester_id = ?"; params.push(options.requester); }
 // Filters: who asked, category, paying company ("none" = not set).
 if (options.who === "none") filter += " AND p.requester_id IS NULL";
 else if (options.who) { filter += " AND p.requester_id = ?"; params.push(options.who); }
 if (options.category) { filter += " AND p.category = ?"; params.push(options.category); }
 if (options.entity === "none") filter += " AND p.paying_entity IS NULL";
 else if (options.entity) { filter += " AND p.paying_entity = ?"; params.push(options.entity); }
 const rows = await queryRows(`SELECT ${COLUMNS} ${FROM} WHERE ${filter} AND ${viewWhere(options.view)}
  ORDER BY CASE WHEN p.status IN (${OPEN_SQL}) THEN 0 WHEN p.status = 'paid' THEN 1 ELSE 2 END, p.requested_on DESC, p.ref_no DESC
  LIMIT ${PAGE + 1} OFFSET ${options.cursor}`, params);
 const [counts] = await queryRows(`SELECT count(*)::int AS n_all, count(*) FILTER (WHERE p.status IN (${OPEN_SQL}))::int AS n_open,
  count(*) FILTER (WHERE p.status = 'paid')::int AS n_paid, count(*) FILTER (WHERE p.status = 'closed')::int AS n_closed,
  count(*) FILTER (WHERE p.discrepancy IS NOT NULL)::int AS n_mismatch, count(*) FILTER (WHERE p.status = 'awaiting_approval')::int AS n_approval ${FROM} WHERE ${filter}`, params);
 const totals = await queryRows(`SELECT p.currency, COALESCE(sum(p.amount) FILTER (WHERE p.status = 'paid'),0)::text AS paid_amount,
  COALESCE(sum(p.amount) FILTER (WHERE p.status IN (${OPEN_SQL})),0)::text AS open_amount ${FROM} WHERE ${filter} GROUP BY p.currency ORDER BY p.currency`, params);
 return {
  payments: rows.slice(0, PAGE).map(normalize),
  counts: { all: Number(counts.n_all), open: Number(counts.n_open), paid: Number(counts.n_paid), closed: Number(counts.n_closed), mismatch: Number(counts.n_mismatch), approval: Number(counts.n_approval) },
  totals: totals.map(t => ({ currency: String(t.currency), paid: String(t.paid_amount), open: String(t.open_amount) })),
  next_cursor: rows.length > PAGE ? String(options.cursor + PAGE) : null,
 };
}

export async function getPayment(id: string) {
 const rows = await queryRows(`SELECT ${COLUMNS} ${FROM} WHERE p.id = ?`, [id]);
 if (!rows[0]) return null;
 const events = await queryRows("SELECT id,kind,from_status,to_status,note,actor,created_at FROM payment_request_events WHERE payment_id = ? ORDER BY created_at DESC, id DESC LIMIT 200", [id]);
 return { payment: normalize(rows[0]), events: events.map(e => ({ ...e, created_at: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at })) as unknown as PaymentEvent[] };
}

export function parseListQuery(url: URL) {
 const viewRaw = url.searchParams.get("view") || "all";
 if (!(listViews as readonly string[]).includes(viewRaw)) throw new HttpError(400, "Invalid view.");
 const q = (url.searchParams.get("q") || "").trim();
 if (q.length > 100) throw new HttpError(400, "Search text is too long.");
 const cursorRaw = url.searchParams.get("cursor") || "0";
 if (!/^\d{1,6}$/.test(cursorRaw)) throw new HttpError(400, "Invalid cursor.");
 const submission = url.searchParams.get("submission");
 if (submission && !/^[0-9a-f-]{36}$/.test(submission)) throw new HttpError(400, "Invalid submission.");
 const transfer = url.searchParams.get("transfer");
 if (transfer && !UUID.test(transfer)) throw new HttpError(400, "Invalid transfer id.");
 const who = url.searchParams.get("who");
 if (who && who !== "none" && !/^user_[A-Za-z0-9]+$/.test(who)) throw new HttpError(400, "Invalid requester filter.");
 const category = url.searchParams.get("category");
 if (category && !(categories as readonly string[]).includes(category)) throw new HttpError(400, "Invalid category filter.");
 const entity = url.searchParams.get("entity");
 if (entity && entity !== "none" && !(entities as readonly string[]).includes(entity)) throw new HttpError(400, "Invalid company filter.");
 return { view: viewRaw as ListView, q, cursor: Number(cursorRaw), submission, transfer, who, category, entity };
}

// ---- Writes -------------------------------------------------------------------------
type Changes = Record<string, DbParam>;
const text = (value: unknown, key: string, max: number, required = false) => {
 if (value === null || value === undefined || value === "") { if (required) throw new HttpError(400, `${key} is required.`); return null; }
 if (typeof value !== "string") throw new HttpError(400, `${key} must be text.`);
 const trimmed = value.trim();
 if (!trimmed) { if (required) throw new HttpError(400, `${key} is required.`); return null; }
 if (trimmed.length > max) throw new HttpError(400, `${key} is too long.`);
 return trimmed;
};
const dateOnly = (value: unknown, key: string, required = false) => {
 const v = text(value, key, 10, required);
 if (v === null) return null;
 const parsed = new Date(`${v}T00:00:00Z`);
 if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== v) throw new HttpError(400, `${key} must be a date (YYYY-MM-DD).`);
 return v;
};
const oneOf = <T extends string>(value: unknown, key: string, allowed: readonly T[], nullable = true) => {
 if ((value === null || value === undefined || value === "") && nullable) return null;
 if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new HttpError(400, `Invalid ${key}.`);
 return value as T;
};
function amountValue(value: unknown) {
 if (value === null || value === undefined || value === "") return null;
 const s = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim().replace(/,/g, "") : "";
 if (!/^\d{1,13}(\.\d{1,2})?$/.test(s) || Number(s) <= 0) throw new HttpError(400, "Amount must be a positive number with up to two decimals.");
 return s;
}
function threadRoot(value: unknown) {
 const v = text(value, "thread", 400);
 if (v === null) return null;
 const fromUrl = v.match(/\/threads\/([A-Za-z0-9]{6,64})/)?.[1] ?? v.match(/[?&]root=([A-Za-z0-9]{6,64})/)?.[1];
 const id = fromUrl ?? v;
 if (!/^[A-Za-z0-9]{6,64}$/.test(id)) throw new HttpError(400, "Thread must be a vendor-payment thread link or id.");
 return id;
}
function fileId(value: unknown) {
 const v = text(value, "invoice file", 400);
 if (v === null) return null;
 const id = v.match(/\/files\/([A-Za-z0-9]{6,64})/)?.[1] ?? v;
 if (!/^[A-Za-z0-9]{6,64}$/.test(id)) throw new HttpError(400, "Invoice file must be a Kylon file link or id.");
 return id;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function instantValue(value: unknown, key: string) {
 const v = text(value, key, 40);
 if (v === null) return null;
 const decoded = decodeInstant(v);
 if (!decoded.ok) throw new HttpError(400, `${key} must be an ISO timestamp with a time zone.`);
 return new Date(decoded.value).toISOString();
}
function feeValue(value: unknown) {
 if (value === null || value === undefined || value === "") return null;
 const s = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim().replace(/,/g, "") : "";
 if (!/^\d{1,13}(\.\d{1,2})?$/.test(s)) throw new HttpError(400, "Fee must be zero or a positive number with up to two decimals.");
 return s;
}
const currencyOrNull = (value: unknown, key: string) => { const c = text(value, key, 3)?.toUpperCase() ?? null; if (c && !/^[A-Z]{3}$/.test(c)) throw new HttpError(400, `${key} must be a three-letter code.`); return c; };
const FIELD_PARSERS: Record<string, (value: unknown) => DbParam> = {
 payee: v => text(v, "Payee", 300, true),
 purpose: v => text(v, "Purpose", 1000),
 category: v => oneOf(v, "category", categories, false),
 amount: v => amountValue(v),
 currency: v => { const c = text(v, "Currency", 3, true)!.toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) throw new HttpError(400, "Currency must be a three-letter code."); return c; },
 status: v => oneOf(v, "status", paymentStatuses, false),
 next_step: v => text(v, "Next step", 2000),
 requester_id: v => { const id = text(v, "Requester", 128); if (id && !/^user_[A-Za-z0-9]+$/.test(id)) throw new HttpError(400, "Requester must be a workspace member id."); return id; },
 requester_name: v => text(v, "Requester name", 200),
 // The Agent that relayed a request for the requester, shown as "via @APAgent".
 requested_via: v => { const id = text(v, "Requested via", 128); if (id && !/^([0-9a-f]{12}|user_[A-Za-z0-9]+)$/.test(id)) throw new HttpError(400, "Requested via must be an Agent or member id."); return id; },
 requested_on: v => dateOnly(v, "Requested on", true),
 due_on: v => dateOnly(v, "Due date"),
 issued_on: v => dateOnly(v, "Invoice date"),
 paying_entity: v => oneOf(v, "paying entity", entities),
 rail: v => text(v, "Paid via", 160),
 provider_ref: v => text(v, "Provider reference", 160),
 invoice_number: v => text(v, "Invoice number", 160),
 invoice_file_id: v => fileId(v),
 payment_note: v => text(v, "Payment note", 2000),
 sent_on: v => dateOnly(v, "Sent on"),
 paid_on: v => dateOnly(v, "Paid on"),
 thread_root_id: v => threadRoot(v),
 submission_id: v => { const id = text(v, "Vendor submission", 36); if (id && !/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "Invalid vendor submission."); return id; },
 airwallex_transfer_id: v => { const id = text(v, "Airwallex transfer id", 36)?.toLowerCase() ?? null; if (id && !UUID.test(id)) throw new HttpError(400, "Airwallex transfer id must be the full transfer UUID."); return id; },
 amount_sent: v => amountValue(v),
 amount_sent_currency: v => currencyOrNull(v, "Amount sent currency"),
 fee: v => feeValue(v),
 fee_currency: v => currencyOrNull(v, "Fee currency"),
 settled_at: v => instantValue(v, "Settled at"),
 settled_basis: v => text(v, "Settlement evidence", 200),
 discrepancy: v => text(v, "Discrepancy", 2000),
 reconciled_at: v => instantValue(v, "Reconciled at"),
};

function parseFields(input: Record<string, unknown>, allowed: readonly string[]) {
 const changes: Changes = {};
 for (const key of Object.keys(input)) {
  if (key === "note") continue;
  if (!allowed.includes(key) || !FIELD_PARSERS[key]) throw new HttpError(400, `Unknown field: ${key}.`);
  changes[key] = FIELD_PARSERS[key](input[key]);
 }
 return changes;
}
export const todayPacific = () => dateToDateOnly(new Date(), PAYMENT_TIME_ZONE) as string;
// Moving to sent or paid without a date records today's Pacific date.
type Current = { id: string; ref_no: number; status: PaymentStatus; requester_id: string | null; payee: string; amount: string | null; currency: string; paying_entity: string | null; rail: string | null; sent_on: string | null; paid_on: string | null; amount_sent: string | null; amount_sent_currency: string | null; fee: string | null; fee_currency: string | null; settled_at: string | null; settled_basis: string | null; airwallex_transfer_id: string | null; provider_event_at: string | null };
const CURRENT_SQL = "SELECT id, ref_no, status, requester_id, payee, amount::text AS amount, currency, paying_entity, rail, sent_on::text AS sent_on, paid_on::text AS paid_on, amount_sent::text AS amount_sent, amount_sent_currency, fee::text AS fee, fee_currency, settled_at::text AS settled_at, settled_basis, airwallex_transfer_id, provider_event_at::text AS provider_event_at FROM payment_requests";
// Provider amounts always carry their currency; clearing one side clears the other.
function pairProviderAmounts(changes: Changes, current: Current | null) {
 for (const [amount, currency, label] of [["amount_sent", "amount_sent_currency", "Amount sent"], ["fee", "fee_currency", "Fee"], ["settled_at", "settled_basis", "Settled time"]] as const) {
  if (changes[amount] === null && !(currency in changes)) changes[currency] = null;
  if (changes[currency] === null && !(amount in changes)) changes[amount] = null;
  const finalAmount = amount in changes ? changes[amount] : current?.[amount] ?? null;
  const finalCurrency = currency in changes ? changes[currency] : current?.[currency] ?? null;
  if ((finalAmount === null) !== (finalCurrency === null)) throw new HttpError(400, label === "Settled time" ? "Settled time needs its evidence (settled_basis), and evidence needs a time." : `${label} and its currency go together.`);
 }
}
// A settled transfer's paid date is its settlement date (Pacific), unless one is given.
function settledDate(changes: Changes, current: Current | null) {
 const status = (changes.status as PaymentStatus | undefined) ?? current?.status;
 if (typeof changes.settled_at === "string" && status === "paid" && !("paid_on" in changes) && !current?.paid_on) changes.paid_on = dateToDateOnly(new Date(changes.settled_at), PAYMENT_TIME_ZONE);
}
function stampDates(changes: Changes, current: { sent_on: string | null; paid_on: string | null } | null) {
 if (changes.status === "paid" && !("paid_on" in changes) && !current?.paid_on) changes.paid_on = todayPacific();
 if (changes.status === "in_transit" && !("sent_on" in changes) && !current?.sent_on) changes.sent_on = todayPacific();
}
function eventNote(input: Record<string, unknown>) { return text(input.note, "Note", 1000); }
const newEventId = () => `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

const WRITABLE = Object.keys(FIELD_PARSERS);

function dbError(error: unknown): never {
 const code = (error as { code?: string })?.code;
 if (code === "23503") throw new HttpError(400, "That vendor submission does not exist.");
 if (code === "23505") throw new HttpError(409, "That Airwallex transfer is already linked to another payment request.");
 if (code === "23514" || code === "22P02" || code === "22003") throw new HttpError(400, "Some values are not valid.");
 throw error;
}

// A request keeps the transfer it is linked to; changing it takes an explicit clear (null) first.
function guardTransferLink(next: DbParam | undefined, current: Current) {
 if (typeof next === "string" && current.airwallex_transfer_id && current.airwallex_transfer_id !== next) {
  throw new HttpError(409, `${refLabel(current.ref_no)} is already linked to Airwallex transfer ${current.airwallex_transfer_id}. Clear the link first if it really changed; nothing was written.`);
 }
}

// ---- Airwallex events -----------------------------------------------------------------
// Default mapping from Airwallex transfer status to request status. Anything else
// (e.g. CANCELLED) is recorded as provider_status without moving the request.
// Ordering is by event time only: a failure, return or reversal that happens after
// PAID is newer, so it does move the request to failed.
const PROVIDER_STATUS_MAP: Record<string, PaymentStatus> = {
 IN_APPROVAL: "awaiting_approval", SCHEDULED: "in_transit", PROCESSING: "in_transit", SENT: "in_transit",
 PAID: "paid", FAILED: "failed", RETURNED: "failed", REVERSED: "failed", REJECTED: "failed",
};
const EVENT_FIELDS = ["transfer_id", "payment_ticket_id", "ticket_id", "event_at", "provider_status", "status", "amount_sent", "amount_sent_currency", "fee", "fee_currency", "settled_at", "settled_basis", "note"];
const ticketId = (value: unknown, key: string) => { const v = text(value, key, 40); if (v && !/^pay_[A-Za-z0-9]{6,40}$/.test(v)) throw new HttpError(400, `${key} must be a payment request id (pay_…).`); return v; };

export async function applyAirwallexEvent(actor: string, actorLabel: string, input: Record<string, unknown>) {
 const unknown = Object.keys(input).filter(k => !EVENT_FIELDS.includes(k));
 if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown.join(", ")}.`);
 const transferId = FIELD_PARSERS.airwallex_transfer_id(input.transfer_id);
 if (!transferId) throw new HttpError(400, "transfer_id is required.");
 const primary = ticketId(input.payment_ticket_id, "payment_ticket_id");
 const legacy = ticketId(input.ticket_id, "ticket_id");
 if (primary && legacy && primary !== legacy) throw new HttpError(409, "payment_ticket_id and ticket_id point to different requests; nothing was written.");
 const ticket = primary ?? legacy;
 const eventAt = instantValue(input.event_at, "event_at");
 if (!eventAt) throw new HttpError(400, "event_at (the provider's event time) is required.");
 const providerStatus = text(input.provider_status, "provider_status", 40)?.toUpperCase() ?? null;
 if (providerStatus && !/^[A-Z_]{2,40}$/.test(providerStatus)) throw new HttpError(400, "provider_status must be the provider's status word, e.g. PAID.");
 const explicitStatus = input.status === undefined ? undefined : FIELD_PARSERS.status(input.status) as PaymentStatus;
 const status = explicitStatus ?? (providerStatus ? PROVIDER_STATUS_MAP[providerStatus] : undefined);

 const byTicket = ticket ? (await queryRows<Current>(`${CURRENT_SQL} WHERE id = ?`, [ticket]))[0] : undefined;
 if (ticket && !byTicket) throw new HttpError(404, `No payment request ${ticket}; nothing was written.`);
 const byTransfer = (await queryRows<Current>(`${CURRENT_SQL} WHERE airwallex_transfer_id = ?`, [transferId]))[0];
 if (byTicket && byTransfer && byTicket.id !== byTransfer.id) throw new HttpError(409, `This transfer is linked to ${refLabel(byTransfer.ref_no)}, not ${refLabel(byTicket.ref_no)}; nothing was written.`);
 const target = byTicket ?? byTransfer;
 if (!target) throw new HttpError(404, "No payment request is linked to this transfer and no payment_ticket_id was given; nothing was written.");
 guardTransferLink(transferId, target);

 const changes: Changes = { airwallex_transfer_id: transferId, provider_event_at: eventAt };
 if (providerStatus) changes.provider_status = providerStatus;
 if (status) changes.status = status;
 for (const key of ["amount_sent", "amount_sent_currency", "fee", "fee_currency", "settled_at", "settled_basis"]) if (key in input) changes[key] = FIELD_PARSERS[key](input[key]);
 pairProviderAmounts(changes, target);
 settledDate(changes, target);
 // Provider dates follow the event, not the moment we process it.
 const eventDate = dateToDateOnly(new Date(eventAt), PAYMENT_TIME_ZONE);
 if (status === "paid" && !("paid_on" in changes) && !target.paid_on) changes.paid_on = eventDate;
 if (status === "in_transit" && !target.sent_on) changes.sent_on = eventDate;
 const keys = Object.keys(changes);
 const set = [...keys.map(k => `${k} = ?`), "updated_by = ?", "updated_at = now()"].join(", ");
 const note = [`Airwallex ${providerStatus ?? status ?? "update"} at ${eventAt}`, eventNote(input)].filter(Boolean).join(". ");
 try {
  // Only an event newer than the last one applied may change the record; repeats and late arrivals are ignored.
  const rows = await queryRows(`WITH old AS (SELECT status FROM payment_requests WHERE id = ?),
   upd AS (UPDATE payment_requests SET ${set} WHERE id = ? AND (provider_event_at IS NULL OR provider_event_at < ?::timestamptz) RETURNING id, status)
   INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor)
   SELECT ?, upd.id, 'provider', old.status, upd.status, ?, ? FROM upd, old RETURNING payment_id`,
   [target.id, ...keys.map(k => changes[k]), actor, target.id, eventAt, `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`, note, actorLabel]);
  return { id: target.id, applied: rows.length > 0, reason: rows.length > 0 ? null : "stale" };
 } catch (error) { if (error instanceof HttpError) throw error; dbError(error); }
}

// What someone outside the vendor-payment Room may set on their own request.
const REQUESTER_FIELDS = ["payee", "purpose", "category", "amount", "currency", "due_on", "issued_on", "invoice_number", "invoice_file_id", "thread_root_id", "next_step", "paying_entity"];

// Returns the new request id and, when it goes to Finance Agent, the queued handoff to deliver.
export async function createPayment(viewer: { actor: string; member: boolean }, actorLabel: string, input: Record<string, unknown>, requesterName: string | null, callerId: string | null) {
 const actor = viewer.actor;
 const changes = parseFields(input, viewer.member ? WRITABLE : REQUESTER_FIELDS);
 if (!changes.payee) throw new HttpError(400, "Payee is required.");
 changes.currency ??= "USD";
 changes.category ??= "other";
 changes.status ??= "requested";
 changes.requested_on ??= todayPacific();
 if (!viewer.member) changes.requester_id = actor;
 if (!("requester_id" in changes) && actor.startsWith("user_")) changes.requester_id = actor;
 if (!changes.requester_name && changes.requester_id === actor && requesterName) changes.requester_name = requesterName;
 pairProviderAmounts(changes, null);
 settledDate(changes, null);
 stampDates(changes, null);
 const id = `pay_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
 const handoffId = autoHandoff(changes.status as PaymentStatus, callerId) ? newHandoffId() : null;
 const keys = Object.keys(changes);
 try {
  // Requests from outside the vendor-payment Room also queue a note to the Room; requests that
  // still need finance work also queue their handoff to Finance Agent.
  const rows = await queryRows(`WITH ins AS (INSERT INTO payment_requests (id,${keys.join(",")},created_by,updated_by)
   VALUES (?,${keys.map(() => "?").join(",")},?,?) RETURNING id,status),
   notice AS (INSERT INTO payment_request_notices (payment_id) SELECT id FROM ins WHERE ?::boolean RETURNING payment_id),
   handoff AS (INSERT INTO payment_request_handoffs (id,payment_id,kind,requested_by) SELECT ?, id, 'created', ? FROM ins WHERE ?::boolean RETURNING id)
   INSERT INTO payment_request_events (id,payment_id,kind,to_status,note,actor) SELECT ?, ins.id, 'created', ins.status, ?, ? FROM ins RETURNING payment_id`,
   [id, ...keys.map(k => changes[k]), actor, actor, !viewer.member, handoffId ?? newHandoffId(), actorLabel, handoffId !== null, newEventId(), eventNote(input), actorLabel]);
  if (!rows.length) throw new HttpError(503, "The request could not be saved.");
 } catch (error) { if (error instanceof HttpError) throw error; dbError(error); }
 return { id, handoffId };
}

export async function updatePayment(viewer: { actor: string; member: boolean }, actorLabel: string, id: string, input: Record<string, unknown>) {
 const actor = viewer.actor;
 const changes = parseFields(input, viewer.member ? WRITABLE : REQUESTER_FIELDS);
 const note = eventNote(input);
 if (!Object.keys(changes).length && !note) throw new HttpError(400, "Nothing to update.");
 const current = await queryRows<Current>(`${CURRENT_SQL} WHERE id = ?`, [id]);
 if (!current[0]) throw new HttpError(404, "Payment request not found.");
 // Outside the Room: only your own request, and only until the team starts on it.
 if (!viewer.member) {
  if (current[0].requester_id !== actor) throw new HttpError(404, "Payment request not found.");
  if (!["requested", "needs_info"].includes(current[0].status)) throw new HttpError(409, "This request is already being processed; ask the vendor-payment team to change it.");
 }
 guardTransferLink(changes.airwallex_transfer_id, current[0]);
 pairProviderAmounts(changes, current[0]);
 settledDate(changes, current[0]);
 stampDates(changes, current[0]);
 // An approval covers exact details: changing payee, amount, currency, paying entity or rail
 // after approval sends the request back to Awaiting approval (AP policy, now enforced here).
 const sameAmount = (a: DbParam | undefined, b: string | null) => (a === null || a === undefined ? null : Number(a).toFixed(2)) === (b === null ? null : Number(b).toFixed(2));
 const detailsChanged = (["payee", "currency", "paying_entity", "rail"] as const).some(k => k in changes && changes[k] !== current[0][k]) || ("amount" in changes && !sameAmount(changes.amount, current[0].amount));
 const voided = current[0].status === "approved" && detailsChanged && !("status" in changes);
 if (voided) changes.status = "awaiting_approval";
 const keys = Object.keys(changes);
 const statusChanged = typeof changes.status === "string" && changes.status !== current[0].status;
 const kind = statusChanged ? "status" : "updated";
 const set = [...keys.map(k => `${k} = ?`), "updated_by = ?", "updated_at = now()"].join(", ");
 try {
  // One statement: the update and its history entry succeed or fail together.
  const rows = await queryRows(`WITH old AS (SELECT status FROM payment_requests WHERE id = ?),
   upd AS (UPDATE payment_requests SET ${set} WHERE id = ? RETURNING id, status)
   INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor)
   SELECT ?, upd.id, ?, old.status, upd.status, ?, ? FROM upd, old RETURNING payment_id`,
   [id, ...keys.map(k => changes[k]), actor, id, `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`, voided ? "status" : kind,
    [voided ? `Details changed after approval (${keys.filter(k => k !== "status").join(", ")}); it needs approval again` : null, note ?? (statusChanged || voided ? null : `Updated ${keys.filter(k => k !== "status").join(", ") || "details"}`)].filter(Boolean).join(". ") || null, actorLabel]);
  if (!rows.length) throw new HttpError(404, "Payment request not found.");
 } catch (error) { if (error instanceof HttpError) throw error; dbError(error); }
}

// ---- Invoice attached in the App ------------------------------------------------------------
// Same rules as vendor submissions: PDF, PNG or JPEG up to 3 MB, checked by content.
export const INVOICE_MAX_BYTES = 3145728;
function invoiceType(bytes: Buffer) {
 if (bytes.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
 if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
 if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
 return null;
}
async function invoiceTarget(viewer: PaymentViewer, id: string) {
 const [current] = await queryRows<Current>(`${CURRENT_SQL} WHERE id = ?`, [id]);
 if (!current || (!viewer.member && current.requester_id !== viewer.actor)) throw new HttpError(404, "Payment request not found.");
 if (!viewer.member && !["requested", "needs_info"].includes(current.status)) throw new HttpError(409, "This request is already being processed; ask the vendor-payment team to change it.");
 return current;
}
export async function saveInvoice(viewer: PaymentViewer, actorLabel: string, id: string, file: { name: string; bytes: Buffer }) {
 await invoiceTarget(viewer, id);
 if (!file.bytes.length) throw new HttpError(400, "Choose an invoice file.");
 if (file.bytes.length > INVOICE_MAX_BYTES) throw new HttpError(413, "The invoice must be smaller than 3 MB.");
 const type = invoiceType(file.bytes);
 if (!type) throw new HttpError(400, "Use a PDF, PNG or JPEG invoice.");
 const name = file.name.replace(/[\r\n\x00-\x1f\/\\]/g, "_").slice(0, 180) || "invoice";
 const sha = createHash("sha256").update(file.bytes).digest("hex");
 const rows = await queryRows(`WITH upd AS (UPDATE payment_requests SET invoice_name = ?, invoice_type = ?, invoice_data = decode(?, 'hex'), invoice_sha256 = ?, updated_by = ?, updated_at = now()
   WHERE id = ? RETURNING id, status)
  INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor) SELECT ?, upd.id, 'updated', upd.status, upd.status, ?, ? FROM upd RETURNING payment_id`,
  [name, type, file.bytes.toString("hex"), sha, viewer.actor, id, newEventId(), `Attached invoice ${name}`, actorLabel]);
 if (!rows.length) throw new HttpError(404, "Payment request not found.");
}
export async function removeInvoice(viewer: PaymentViewer, actorLabel: string, id: string) {
 await invoiceTarget(viewer, id);
 const rows = await queryRows(`WITH upd AS (UPDATE payment_requests SET invoice_name = NULL, invoice_type = NULL, invoice_data = NULL, invoice_sha256 = NULL, updated_by = ?, updated_at = now()
   WHERE id = ? AND invoice_data IS NOT NULL RETURNING id, status)
  INSERT INTO payment_request_events (id,payment_id,kind,from_status,to_status,note,actor) SELECT ?, upd.id, 'updated', upd.status, upd.status, 'Removed the attached invoice', ? FROM upd RETURNING payment_id`,
  [viewer.actor, id, newEventId(), actorLabel]);
 if (!rows.length) throw new HttpError(404, "No invoice is attached.");
}
export async function readInvoice(viewer: PaymentViewer, id: string) {
 const [row] = await queryRows("SELECT requester_id, invoice_name, invoice_type, invoice_data FROM payment_requests WHERE id = ?", [id]);
 if (!row || (!viewer.member && row.requester_id !== viewer.actor) || !row.invoice_data) throw new HttpError(404, "Invoice not found.");
 return { name: String(row.invoice_name), type: String(row.invoice_type), data: row.invoice_data as Buffer };
}

// Display names for requesters. Runs with the viewer's own Kylon session; agents
// calling the API get the stored name instead.
export async function memberNames(request: Request, ids: (string | null)[], fallback: Map<string, string> = new Map()): Promise<Map<string, string>> {
 const live = await profileNames(request, ids);
 return new Map([...fallback, ...live]);
}
async function profileNames(request: Request, ids: (string | null)[]): Promise<Map<string, string>> {
 const wanted = [...new Set(ids.filter((id): id is string => !!id && /^(user_[A-Za-z0-9]+|[0-9a-f]{12})$/.test(id)))].slice(0, 100);
 const cookie = request.headers.get("cookie");
 const base = process.env.KYLON_API_BASE ?? process.env.P2_API_BASE;
 const app = process.env.KYLON_APP_ID;
 if (!wanted.length || !cookie || !base || !app) return new Map();
 const path = "/data/workspace-member-profiles";
 try {
  const response = await fetch(`${base.replace(/\/+$/, "")}/api/build-apps/${encodeURIComponent(app)}${path}?ids=${encodeURIComponent(wanted.join(","))}`,
   { headers: { accept: "application/json", cookie }, cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!response.ok) { console.warn("payment_member_profiles", { path, status: response.status }); return new Map(); }
  const body = await response.json() as { members?: { id?: unknown; display_name?: unknown }[] };
  return new Map((Array.isArray(body.members) ? body.members : [])
   .filter(m => typeof m?.id === "string" && typeof m?.display_name === "string")
   .map(m => [m.id as string, m.display_name as string]));
 } catch (error) {
  console.warn("payment_member_profiles", { path, error: error instanceof Error ? error.message : String(error) });
  return new Map();
 }
}

// History actors look like "user_1", "user_1 via __FINANCE_AGENT_ID__" or an Agent id.
export const actorIds = (actor: string) => actor.split(" via ").map(part => part.trim()).filter(Boolean);
export const actorName = (actor: string, names: Map<string, string>) => actorIds(actor).map(id => names.get(id) ?? id).join(" via ");

export function withNames(payments: Payment[], names: Map<string, string>) {
 return payments.map(p => ({ ...p, requester_name: (p.requester_id && names.get(p.requester_id)) || p.requester_name,
  requested_via_name: p.requested_via ? names.get(p.requested_via) ?? null : null }));
}

// Who has filed requests, for the Requested by filter.
export async function requesterFacets(): Promise<{ id: string | null; n: number }[]> {
 const rows = await queryRows("SELECT requester_id, count(*)::int AS n FROM payment_requests GROUP BY requester_id ORDER BY n DESC");
 return rows.map(r => ({ id: (r.requester_id as string | null) ?? null, n: Number(r.n) }));
}

// Requesters outside the vendor-payment Room follow status, dates, amount and invoice.
// Finance details and links into the Room stay with the Room.
const ROOM_ONLY_FIELDS = ["airwallex_transfer_id", "amount_sent", "amount_sent_currency", "fee", "fee_currency", "settled_at", "settled_basis",
 "discrepancy", "reconciled_at", "provider_status", "provider_event_at", "payment_note", "thread_root_id", "submission_id", "submission_name", "submission_invoice_name"] as const;
export function forRequester(p: Payment): Payment {
 const out = { ...p } as Record<string, unknown>;
 for (const key of ROOM_ONLY_FIELDS) out[key] = null;
 return out as unknown as Payment;
}
// The team's own notes in the history stay with the Room; the requester sees what changed and their own notes.
export function eventsForRequester<E extends { actor: string; note: string | null }>(events: E[], requester: string) {
 return events.map(e => actorIds(e.actor)[0] === requester ? e : { ...e, note: null });
}

export function assertSameOrigin(request: Request) {
 const origin = request.headers.get("origin");
 if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "Cross-site changes are not allowed.");
}

export async function readJson(request: Request) {
 let body: unknown;
 try { body = await request.json(); } catch { throw new HttpError(400, "Send a JSON object."); }
 if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Send a JSON object.");
 return body as Record<string, unknown>;
}
