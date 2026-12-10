// Daily pending vendor payments digest template.
// Lists every open payment request and every reconciliation mismatch from the Vendor Payments App,
// classifies blockers into compact buckets, and posts one read-only summary card to the AP room.
//
// Fill every __PLACEHOLDER__ before enabling. Keep DRY_RUN = true on your first run.
// When pasting directly into a Kylon Automation, invoke: await runDailyPendingDigest();
import { ctx, app } from "@kylon/workflow-sdk";

const DRY_RUN = process.env.DRY_RUN !== "0";
const WORKSPACE_ID = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const VENDOR_PAYMENT_ROOM_ID = process.env.VENDOR_PAYMENT_ROOM_ID || "__VENDOR_PAYMENT_ROOM_ID__";
const VENDOR_PAYMENTS_APP_ID = process.env.VENDOR_PAYMENTS_APP_ID || "__VENDOR_PAYMENTS_APP_ID__";

const escapeCell = (v: string) => v.replace(/\|/g, "\\|").replace(/\s*\r?\n\s*/g, " ").trim();

export interface PaymentRow {
  id: string;
  ref_no: number;
  payee: string;
  amount: string | null;
  currency: string;
  status: string;
  rail: string | null;
  next_step: string | null;
  requested_on: string;
  thread_root_id: string | null;
  discrepancy: string | null;
}

export type BucketKey = "mismatch" | "card_checkout" | "awaiting_approval" | "needs_info" | "in_flight";

export function classifyPayment(p: PaymentRow): { bucket: BucketKey; priority: number; blocker: string } {
  if (p.discrepancy) {
    return { bucket: "mismatch", priority: 1, blocker: `Reconciliation mismatch: ${p.discrepancy}` };
  }
  const railLower = (p.rail || "").toLowerCase();
  const isCard = railLower.includes("stripe") || railLower.includes("card") || railLower.includes("paypal");
  if (p.status === "approved" && isCard) {
    return { bucket: "card_checkout", priority: 2, blocker: "Approved for company card checkout" };
  }
  if (p.status === "awaiting_approval") {
    return { bucket: "awaiting_approval", priority: 3, blocker: "Checked by AP Agent, awaiting approver click" };
  }
  if (p.status === "needs_info" || p.status === "failed") {
    return { bucket: "needs_info", priority: 4, blocker: p.status === "failed" ? "Transfer failed or returned" : "Missing required details or invoice" };
  }
  return { bucket: "in_flight", priority: 5, blocker: `Status: ${p.status}` };
}

export function buildDigestCard(openRows: PaymentRow[], mismatchRows: PaymentRow[], dateLabel: string) {
  const byId = new Map<string, PaymentRow>();
  for (const r of [...openRows, ...mismatchRows]) byId.set(r.id, r);
  const items = [...byId.values()].map((p) => ({ p, meta: classifyPayment(p) }));
  items.sort((a, b) => a.meta.priority - b.meta.priority || a.p.requested_on.localeCompare(b.p.requested_on));

  const counts: Record<BucketKey, number> = {
    mismatch: 0,
    card_checkout: 0,
    awaiting_approval: 0,
    needs_info: 0,
    in_flight: 0,
  };
  for (const item of items) counts[item.meta.bucket]++;

  const stats: Array<{ label: string; value: string }> = [
    { label: "Awaiting approval", value: String(counts.awaiting_approval) },
    { label: "Card checkout", value: String(counts.card_checkout) },
    { label: "Needs info", value: String(counts.needs_info) },
    { label: "Mismatch", value: String(counts.mismatch) },
  ];

  const effectiveWs = WORKSPACE_ID.startsWith("__") && ctx.workspaceId ? ctx.workspaceId : WORKSPACE_ID;
  const rows = items.map(({ p, meta }) => {
    const ref = `VP-${String(p.ref_no).padStart(3, "0")}`;
    const safePayee = escapeCell(p.payee);
    const label = p.thread_root_id
      ? `[${ref} ${safePayee}](/workspaces/${effectiveWs}/rooms/${VENDOR_PAYMENT_ROOM_ID}/threads/${p.thread_root_id})`
      : `${ref} ${safePayee}`;
    const amount = p.amount ? `${p.currency} ${p.amount}` : `${p.currency} TBD`;
    return {
      payment: label,
      amount: escapeCell(amount),
      blocker: escapeCell(meta.blocker),
      next_step: escapeCell(p.next_step || "Review in thread"),
    };
  });

  const fallbackLines = [
    `Pending vendor payments (${dateLabel}): ${openRows.length} open, ${mismatchRows.length} mismatches`,
    ...rows.map((r) => `- ${r.payment} | ${r.amount} | ${r.blocker} | ${r.next_step}`),
  ];

  return {
    total: items.length,
    counts,
    blocks: [
      {
        type: "item",
        title: `Pending vendor payments | ${dateLabel}`,
        description: `${openRows.length} open, ${mismatchRows.length} mismatches`,
      },
      { type: "stats", items: stats },
      {
        type: "markdown",
        content: [
          "| Payment | Amount | Blocked on | Next step |",
          "|---|---|---|---|",
          ...rows.map((r) => `| ${r.payment} | ${r.amount} | ${r.blocker} | ${r.next_step} |`),
        ].join("\n"),
      },
    ],
    fallback: fallbackLines.join("\n"),
  };
}

async function fetchView(view: "open" | "mismatch"): Promise<PaymentRow[]> {
  const out: PaymentRow[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 25; page++) {
    const query: Record<string, string> = { view };
    if (cursor) query.cursor = cursor;
    const res = await app.call(VENDOR_PAYMENTS_APP_ID, { method: "GET", path: "/api/payments", query });
    const list = Array.isArray(res?.payments) ? (res.payments as PaymentRow[]) : [];
    out.push(...list);
    cursor = typeof res?.next_cursor === "string" && res.next_cursor ? res.next_cursor : null;
    if (!cursor) break;
  }
  return out;
}

export async function runDailyPendingDigest(): Promise<void> {
  const openRows = await fetchView("open");
  const mismatchRows = await fetchView("mismatch");
  const today = new Date();
  const dateLabel = `${today.getUTCMonth() + 1}/${today.getUTCDate()}`;

  if (openRows.length === 0 && mismatchRows.length === 0) {
    console.log("No pending vendor payments today.");
    return;
  }

  const digest = buildDigestCard(openRows, mismatchRows, dateLabel);
  if (DRY_RUN) {
    console.log("[DRY_RUN] digest counts", JSON.stringify({ open: openRows.length, mismatch: mismatchRows.length, buckets: digest.counts }));
    return;
  }

  const base = (process.env.KYLON_API_BASE || "").replace(/\/+$/, "");
  const token = process.env.KYLON_API_TOKEN || "";
  if (!base || !token) throw new Error("Missing KYLON_API_BASE or KYLON_API_TOKEN");

  const res = await fetch(`${base}/workspaces/${ctx.workspaceId}/rooms/${VENDOR_PAYMENT_ROOM_ID}/messages/ui`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fallback_text: digest.fallback, blocks: digest.blocks }),
  });
  if (!res.ok) throw new Error(`post digest failed: ${res.status}`);
}
