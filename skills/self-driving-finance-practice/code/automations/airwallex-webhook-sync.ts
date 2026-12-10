// Airwallex webhook receiver template.
// Configure HMAC signature verification on the Kylon inbound webhook trigger before enabling.
// This script validates required fields, reconciles status/amounts/fees back to the Vendor Payments App,
// deduplicates against existing cards, and posts a compact status card into the originating thread.
//
// Fill every __PLACEHOLDER__ before enabling. Keep DRY_RUN = true on your first run.
// When pasting directly into a Kylon Automation, invoke: await runAirwallexWebhook();
import { ctx, state, app } from "@kylon/workflow-sdk";

const DRY_RUN = process.env.DRY_RUN !== "0";
const VENDOR_PAYMENTS_APP = process.env.VENDOR_PAYMENTS_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";
const FALLBACK_FINANCE_ROOM = process.env.FINANCE_FALLBACK_ROOM_ID || "__FINANCE_FALLBACK_ROOM_ID__";

type Display = { icon: string; title: string; important: boolean };

const TRANSFER_DISPLAY: Record<string, Display> = {
  SCHEDULED: { icon: "🟢", title: "Airwallex: Transfer released", important: true },
  PROCESSING: { icon: "⏳", title: "Airwallex: Transfer processing", important: false },
  SENT: { icon: "✅", title: "Airwallex: Transfer sent", important: true },
  PAID: { icon: "✅", title: "Airwallex: Transfer paid", important: true },
  FAILED: { icon: "❌", title: "Airwallex: Transfer failed", important: true },
  DECLINED: { icon: "❌", title: "Airwallex: Transfer declined", important: true },
  CANCELLED: { icon: "⚠️", title: "Airwallex: Transfer cancelled", important: true },
  CANCELED: { icon: "⚠️", title: "Airwallex: Transfer cancelled", important: true },
  REVERSED: { icon: "🔁", title: "Airwallex: Transfer reversed", important: true },
  REFUNDED: { icon: "🔁", title: "Airwallex: Transfer refunded", important: true },
  RETURNED: { icon: "🔁", title: "Airwallex: Transfer returned", important: true },
};

const BATCH_DISPLAY: Record<string, Display> = {
  FUNDED: { icon: "✅", title: "Airwallex: Batch payout funded", important: false },
  FAILED: { icon: "❌", title: "Airwallex: Batch funding failed", important: true },
};

export function formatMoney(amount: unknown, currency: unknown): string {
  if (amount === undefined || amount === null || !currency) return "";
  const n = typeof amount === "string" ? parseFloat(amount) : Number(amount);
  if (!Number.isFinite(n)) return "";
  return `${String(currency)} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function extractBeneficiaryName(b: any): string {
  if (!b || typeof b !== "object") return "";
  const entity = b.entity ?? b;
  if (entity?.company_name) return String(entity.company_name);
  const full = `${entity?.first_name ?? ""} ${entity?.last_name ?? ""}`.trim();
  if (full) return full;
  if (entity?.bank_details?.account_name) return String(entity.bank_details.account_name);
  return typeof b.name === "string" ? b.name : "";
}

export function normalizeIsoTimestamp(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  const parsed = new Date(value.replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export function buildBoardWritePayload(event: any): Record<string, unknown> | null {
  const obj = event?.data && typeof event.data.object === "object" && event.data.object !== null
    ? event.data.object
    : event?.data;
  const transferId = String(obj?.id ?? "");
  const providerStatus = String(obj?.status ?? "").toUpperCase();
  const eventAt = normalizeIsoTimestamp(event?.created_at) || normalizeIsoTimestamp(obj?.updated_at);
  if (!transferId || !providerStatus || !eventAt) return null;

  const md = obj?.metadata ?? {};
  const body: Record<string, unknown> = {
    transfer_id: transferId,
    provider_status: providerStatus,
    event_at: eventAt,
  };
  const ticket =
    typeof md.payment_ticket_id === "string" && md.payment_ticket_id
      ? md.payment_ticket_id
      : typeof md.ticket_id === "string" && md.ticket_id
        ? md.ticket_id
        : "";
  if (ticket) body.payment_ticket_id = ticket;

  const srcAmt = Number(obj?.source_amount);
  if (Number.isFinite(srcAmt) && srcAmt > 0 && obj?.source_currency) {
    body.amount_sent = String(srcAmt);
    body.amount_sent_currency = String(obj.source_currency);
  }
  const feeAmt = Number(obj?.fee_amount);
  if (Number.isFinite(feeAmt) && feeAmt >= 0 && obj?.fee_amount !== undefined && obj?.fee_currency) {
    body.fee = String(feeAmt);
    body.fee_currency = String(obj.fee_currency);
  }
  return body;
}

export function buildReceiptCard(event: any): { blocks: any[]; fallback: string } | null {
  const eventId = String(event?.id ?? "");
  const eventName = String(event?.name ?? "");
  const data = event?.data;
  const obj = data && typeof data.object === "object" && data.object !== null ? data.object : data;
  const shortId = (id: string) => (id && id.length > 10 ? `${id.slice(0, 8)}...` : id);

  const isTransfer = eventName.startsWith("transfer.") || eventName.startsWith("payout.transfer.");
  const isBatch = eventName.startsWith("payout.batch_transfers.") || eventName.startsWith("batch_transfer.");
  const isDeposit = eventName.startsWith("deposit.");
  const isPing = eventName === "ping" || eventName === "test" || eventName === "webhook.test";

  const makeCard = (
    icon: string,
    title: string,
    subtitle: string,
    stats: Array<{ label: string; value: string; hint?: string }>,
    important: boolean,
    statusFields: Array<{ label: string; value: string }>,
  ) => {
    const blocks: any[] = [{ type: "item", title: `${icon} ${title}`, description: subtitle || undefined }];
    const compactStats = stats.filter((s) => s.value && s.value !== "N/A").slice(0, 4);
    if (compactStats.length >= 2) blocks.push({ type: "stats", items: compactStats });
    if (important && statusFields.length > 0) blocks.push({ type: "stats", items: statusFields.slice(0, 4) });
    return blocks;
  };

  if (isPing) {
    return {
      blocks: [{
        type: "item",
        title: "🏓 Airwallex webhook test passed",
        description: "Transfers with metadata.origin_room_id route back to their originating thread; others fall back to the finance room.",
      }],
      fallback: "Airwallex webhook test passed",
    };
  }

  if (isTransfer) {
    const status = String(obj?.status ?? "").toUpperCase();
    const isReleaseEvent = eventName === "payout.transfer.scheduled" || eventName === "transfer.scheduled";
    const display = status === "SCHEDULED" && !isReleaseEvent ? undefined : TRANSFER_DISPLAY[status];
    if (!display) return null;

    const id = String(obj?.id ?? eventId);
    const src = formatMoney(obj?.source_amount, obj?.source_currency);
    const dst = formatMoney(obj?.transfer_amount ?? obj?.beneficiary_amount, obj?.transfer_currency ?? obj?.beneficiary_currency);
    const payee = extractBeneficiaryName(obj?.beneficiary);
    const reference = obj?.reference ? String(obj.reference) : "";
    const amountStr = src && dst && dst !== src ? `${src} to ${dst}` : src || dst || "";
    const subtitle = [payee, amountStr].filter(Boolean).join(" | ");
    const stats = [
      { label: "Payee", value: payee || "N/A" },
      { label: "Amount", value: amountStr || "N/A" },
      { label: "Reference", value: reference || "N/A" },
      { label: "Transfer ID", value: shortId(id), hint: id },
    ];
    const statusFields: Array<{ label: string; value: string }> = [];
    if (display.important) {
      statusFields.push({ label: "Status", value: status });
      const ts = obj?.transaction_status ?? obj?.transactions?.[0]?.status;
      if (ts) statusFields.push({ label: "Transaction", value: String(ts) });
      const fr = obj?.failure_reason ?? obj?.failure?.message ?? obj?.failure?.reason;
      if (fr) statusFields.push({ label: "Failure reason", value: String(fr) });
      const fs = obj?.failure_source ?? obj?.failure?.source;
      if (fs) statusFields.push({ label: "Failure source", value: String(fs) });
    }
    return {
      blocks: makeCard(display.icon, display.title, subtitle, stats, display.important, statusFields),
      fallback: `${display.title}: ${payee || "unknown"} | ${amountStr || "unknown"} | ref ${reference || "none"} | id ${id}`,
    };
  }

  if (isBatch) {
    const kind = eventName.replace(/^payout\.batch_transfers\./, "").replace(/^batch_transfer\./, "");
    const status = kind.startsWith("funding.") ? kind.replace("funding.", "").toUpperCase() : String(obj?.status ?? "").toUpperCase();
    const display = BATCH_DISPLAY[status];
    if (!display) return null;

    const id = String(obj?.id ?? eventId);
    const amount = formatMoney(obj?.funding_amount ?? obj?.amount, obj?.funding_currency ?? obj?.currency);
    const count = obj?.transfer_count ?? obj?.count;
    const reason = obj?.failure_reason ?? obj?.reason ? String(obj?.failure_reason ?? obj?.reason) : "";
    const subtitle = [amount, count != null ? `${count} transfers` : ""].filter(Boolean).join(" | ");
    const stats = [
      { label: "Amount", value: amount || "N/A" },
      { label: "Count", value: count != null ? String(count) : "N/A" },
      { label: "Batch ID", value: shortId(id), hint: id },
    ];
    const statusFields: Array<{ label: string; value: string }> = [];
    if (display.important) {
      statusFields.push({ label: "Status", value: status });
      if (reason) statusFields.push({ label: "Reason", value: reason });
    }
    return {
      blocks: makeCard(display.icon, display.title, subtitle, stats, display.important, statusFields),
      fallback: `${display.title}: ${amount || "unknown"} | id ${id}`,
    };
  }

  if (isDeposit) {
    const status = String(obj?.status ?? "").toUpperCase();
    if (!status || status === "COMPLETED" || status === "SETTLED" || status === "RECEIVED") {
      const amount = formatMoney(obj?.amount, obj?.currency);
      const id = String(obj?.id ?? eventId);
      return {
        blocks: [
          { type: "item", title: "💰 Airwallex: Deposit received", description: amount || undefined },
          { type: "stats", items: [{ label: "Amount", value: amount || "N/A" }, { label: "Deposit ID", value: shortId(id), hint: id }] },
        ],
        fallback: `Airwallex deposit received: ${amount || "unknown"} | id ${id}`,
      };
    }
  }

  return null;
}

export async function runAirwallexWebhook(): Promise<void> {
  if (ctx.trigger.kind !== "webhook") {
    throw new Error(`Unexpected trigger kind: ${ctx.trigger.kind}`);
  }
  const event = ctx.trigger.bodyJson as any;
  const eventId = typeof event?.id === "string" ? event.id : "";
  const eventName = typeof event?.name === "string" ? event.name : "";
  const accountId = typeof event?.account_id === "string" ? event.account_id : "";
  const createdAt = typeof event?.created_at === "string" ? event.created_at : "";
  if (!eventId || !eventName || !accountId || !createdAt || !event?.data || typeof event.data !== "object") {
    throw new Error("Airwallex webhook payload missing required fields");
  }

  const isTransfer = eventName.startsWith("transfer.") || eventName.startsWith("payout.transfer.");
  if (isTransfer) {
    const payload = buildBoardWritePayload(event);
    if (payload) {
      if (DRY_RUN) {
        // Rehearsal logs never print payee names, amounts or references.
        console.log("[DRY_RUN] would POST /api/payments/airwallex-events", JSON.stringify({ fields: Object.keys(payload as object).length, event: eventName }));
      } else {
        try {
          const res = await Promise.race([
            app.call(VENDOR_PAYMENTS_APP, { method: "POST", path: "/api/payments/airwallex-events", body: payload }),
            new Promise((_, rej) => setTimeout(() => rej(new Error("board write timeout 20s")), 20000)),
          ]);
          console.log("board write ok", JSON.stringify({ ok: true, keys: res && typeof res === "object" ? Object.keys(res as object) : [] }));
        } catch (err: any) {
          console.error("board write failed (card delivery continues):", String(err?.message ?? err).slice(0, 300));
        }
      }
    }
  }

  const receipt = buildReceiptCard(event);
  const prior = await state.get({ includeCurrentRun: true });
  const businessState: Record<string, unknown> =
    prior?.state && typeof prior.state === "object" ? { ...(prior.state as Record<string, unknown>) } : {};

  if (!receipt) {
    businessState.last_event_id = eventId;
    businessState.last_event_name = eventName;
    businessState.last_processed_at = new Date().toISOString();
    if (!DRY_RUN) {
      await state.set(businessState, { schemaVersion: "airwallex_webhook_v5_state", businessDate: createdAt.slice(0, 10), validationStatus: "passed" });
    } else {
      console.log("[DRY_RUN] silent event skipped:", eventName);
    }
    return;
  }

  const obj = event.data?.object ?? event.data;
  const md = obj?.metadata ?? {};
  const originRoomId = typeof md.origin_room_id === "string" ? md.origin_room_id : "";
  const originThreadRoot = typeof md.origin_thread_root_id === "string" ? md.origin_thread_root_id : "";
  const destinationRoom = originRoomId || FALLBACK_FINANCE_ROOM;
  const destinationParent = originRoomId ? originThreadRoot : "";

  if (DRY_RUN) {
    console.log("[DRY_RUN] would post receipt card", JSON.stringify({ destinationRoom, destinationParent, blocks: receipt.blocks.length, fallbackChars: receipt.fallback.length }));
    return;
  }

  const base = (process.env.KYLON_API_BASE || "").replace(/\/+$/, "");
  const token = process.env.KYLON_API_TOKEN || "";
  if (!base || !token) throw new Error("Missing KYLON_API_BASE or KYLON_API_TOKEN");
  const workspaceId = ctx.workspaceId;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  async function postCard(roomId: string, parentId: string) {
    const body: Record<string, unknown> = { fallback_text: receipt!.fallback, blocks: receipt!.blocks };
    if (parentId) body.parent_id = parentId;
    const res = await fetch(`${base}/workspaces/${workspaceId}/rooms/${roomId}/messages/ui`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`postCard ${roomId} status ${res.status}`);
    return res.json().catch(() => ({}));
  }

  async function findExisting(roomId: string, parentId: string, transferId: string, status: string) {
    const url = parentId
      ? `${base}/workspaces/${workspaceId}/rooms/${roomId}/messages/${parentId}/thread?limit=100`
      : `${base}/workspaces/${workspaceId}/search?q=${encodeURIComponent(transferId)}&types=message&offset=0`;
    const res = await fetch(url, { method: "GET", headers });
    if (!res.ok) return null;
    const payload: any = await res.json();
    const records: any[] = parentId
      ? Array.isArray(payload?.replies) ? payload.replies : []
      : Array.isArray(payload?.groups) ? payload.groups.flatMap((g: any) => Array.isArray(g?.items) ? g.items : []) : [];
    const targetStatus = status.toUpperCase();
    return records.find((m: any) => {
      const ui = m?.metadata?.ui;
      if (!ui || !Array.isArray(ui.blocks)) return false;
      const serialized = JSON.stringify(ui);
      return serialized.includes(transferId) && (!targetStatus || serialized.toUpperCase().includes(targetStatus));
    }) || null;
  }

  const deliveryId = String(obj?.id ?? eventId);
  const deliveryStatus = String(obj?.status ?? "").toUpperCase();
  let deliveredMessageId = "";

  try {
    const existing = await findExisting(destinationRoom, destinationParent, deliveryId, deliveryStatus);
    if (existing) {
      deliveredMessageId = String(existing.id ?? "");
    } else {
      const posted: any = await postCard(destinationRoom, destinationParent);
      deliveredMessageId = String(posted?.message?.id ?? posted?.id ?? "");
    }
  } catch {
    const posted: any = await postCard(FALLBACK_FINANCE_ROOM, "");
    deliveredMessageId = String(posted?.message?.id ?? posted?.id ?? "");
  }

  businessState.last_event_id = eventId;
  businessState.last_event_name = eventName;
  businessState.last_transfer_id = deliveryId;
  businessState.last_status = deliveryStatus;
  businessState.last_delivery_message_id = deliveredMessageId;
  businessState.last_processed_at = new Date().toISOString();
  await state.set(businessState, { schemaVersion: "airwallex_webhook_v5_state", businessDate: createdAt.slice(0, 10), validationStatus: "passed" });
}
