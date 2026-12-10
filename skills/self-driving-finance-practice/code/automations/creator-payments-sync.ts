// Creator Payments to payment-tracking room sync template.
// Polls the Creator Payments App, creates one thread per creator handle, posts full payout
// details and live post submissions, and updates the thread title as status progresses.
//
// Fill every __PLACEHOLDER__ before enabling. Keep DRY_RUN = true on your first run.
// When pasting directly into a Kylon Automation, invoke: await runCreatorPaymentsSync();
import { state, app } from "@kylon/workflow-sdk";

const DRY_RUN = process.env.DRY_RUN !== "0";
const WORKSPACE_ID = process.env.KYLON_WORKSPACE_ID || "__WORKSPACE_ID__";
const APP_HOME_ROOM_ID = process.env.CREATOR_APP_HOME_ROOM_ID || "__CREATOR_APP_HOME_ROOM_ID__";
const DELIVERY_ROOM_ID = process.env.CREATOR_PAYMENT_ROOM_ID || "__CREATOR_PAYMENT_ROOM_ID__";
const CREATOR_PAYMENTS_APP_ID = process.env.CREATOR_PAYMENTS_APP_ID || "__CREATOR_PAYMENTS_APP_ID__";
const CUTOFF_ISO = process.env.CREATOR_SYNC_CUTOFF_ISO || "2026-01-01T00:00:00Z";
const NOTIFY_USER_IDS = (process.env.CREATOR_NOTIFY_USER_IDS || "__NOTIFY_USER_ID_1__,__NOTIFY_USER_ID_2__")
  .split(",")
  .map((s) => s.trim())
  .filter((s) => s && !s.startsWith("__"));

export type Rec = { record_id: string; created_at?: string; updated_at?: string; data: Record<string, any> };
type ThreadRef = { root: string; title: string; handle: string };

const METHOD_LABELS: Record<string, string> = {
  bank_transfer: "Bank transfer",
  paypal: "PayPal invoice",
  stripe: "Stripe",
};
const STATUS_LABELS: Record<string, string> = {
  new: "Submitted",
  checking: "Checking",
  verified: "Verified",
  approved: "Approved",
  payment_requested: "Payment requested",
  deposit_paid: "50% paid",
  paid_in_full: "Paid",
  confirmed: "Confirmed",
  needs_fix: "Needs fix",
  superseded: "Superseded",
};
const LOCAL_CODE_LABELS: Record<string, string> = {
  aba_routing: "ABA routing",
  sort_code: "Sort code",
  ifsc: "IFSC",
  bsb: "BSB",
  iban: "IBAN",
  transit_institution: "Transit + institution",
  routing_number: "Routing number",
  bank_code: "Bank / branch code",
};

export const normHandle = (h: unknown) => String(h ?? "").trim().replace(/^@/, "");
export const validHandle = (h: string) => /^[A-Za-z0-9_]{1,15}$/.test(h);
export const profileUrl = (h: string) => `https://x.com/${h}`;
export const safeText = (v: unknown) =>
  String(v ?? "")
    .replace(/@/g, "@\u200b")
    .replace(/[`*_[\]<>]/g, (c) => "\\" + c)
    .replace(/\s*\n\s*/g, " / ")
    .trim();

export function safeUrlLink(v: unknown): string {
  const u = String(v ?? "").trim();
  if (!/^https?:\/\/[^\s]+$/i.test(u)) return safeText(u) || "(not provided)";
  const href = u.replace(/[()<>]/g, (c) => encodeURIComponent(c));
  const label = u.replace(/^https?:\/\//i, "").replace(/\?.*$/, "").replace(/[\[\]`*<>]/g, "");
  return `[${label}](${href})`;
}

export function formatFee(v: unknown): string {
  const n = Number(v);
  return v != null && v !== "" && !Number.isNaN(n) ? `$${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}` : "Fee TBD";
}

export function buildCreatorThreadTitle(handle: string, currentPay: Rec | undefined, postCount: number): string {
  const link = validHandle(handle) ? profileUrl(handle) : "profile unknown";
  const method = METHOD_LABELS[String(currentPay?.data.payment_method ?? "")] || "Method TBD";
  const statusRaw = String(currentPay?.data.status ?? "");
  const statusPart = statusRaw && statusRaw !== "new" ? `, ${STATUS_LABELS[statusRaw] ?? statusRaw}` : "";
  const payPart = currentPay ? `${formatFee(currentPay.data.agreed_fee_usd)} ${method}${statusPart}` : "No payout details yet";
  const postPart = postCount > 0 ? (statusRaw === "paid_in_full" ? "Post submitted" : "Post submitted, verify live") : "Not posted yet";
  return `@${handle} (${link}) | ${payPart} | ${postPart}`;
}

const FULL_FIELDS: Array<[string, string]> = [
  ["x_handle", "X handle"],
  ["payee_type", "Payee type"],
  ["full_name", "Full name"],
  ["business_name", "Business name"],
  ["email", "Email"],
  ["country", "Country"],
  ["tax_status", "Tax status"],
  ["agreed_fee_usd", "Agreed fee (USD)"],
  ["payment_method", "Payment method"],
  ["paypal_invoice_url", "PayPal invoice URL"],
  ["stripe_link_deposit", "Stripe invoice link"],
  ["bank_account_holder", "Account holder"],
  ["bank_name", "Bank name"],
  ["bank_country", "Bank country"],
  ["account_number", "Account number"],
  ["account_type", "Account type"],
  ["account_currency", "Currency"],
  ["swift_bic", "SWIFT/BIC"],
  ["local_code_type", "Local code type"],
  ["local_code", "Local code"],
  ["notes", "Notes"],
];

const isFilled = (v: unknown) => v != null && String(v).trim() !== "";

export function maskAccountNumber(v: unknown): string {
  const digits = String(v ?? "").replace(/\s+/g, "");
  if (!digits) return "";
  return digits.length <= 4 ? "masked" : `ending ${digits.slice(-4)}`;
}

export function formatSubmissionDetails(d: Record<string, any>): string {
  const lines = FULL_FIELDS.filter(([k]) => isFilled(d[k])).map(([k, label]) => {
    const val =
      k === "account_number"
        ? maskAccountNumber(d[k])
        : k === "payment_method"
          ? METHOD_LABELS[String(d[k])] ?? String(d[k])
          : k === "agreed_fee_usd"
            ? formatFee(d[k])
            : k === "local_code_type"
              ? LOCAL_CODE_LABELS[String(d[k]).toLowerCase()] ?? String(d[k])
              : d[k];
    return `- ${label}: ${safeText(val)}`;
  });
  return `**Creator submission**\n${lines.join("\n") || "- (empty form)"}`;
}

/** Log-safe summary of an outgoing message: which fields are set and how long, no values. */
export function dryRunShape(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === "string") out[k] = { chars: v.length };
    else if (Array.isArray(v)) out[k] = { items: v.length };
    else if (v && typeof v === "object") out[k] = { keys: Object.keys(v as object).length };
    else out[k] = typeof v;
  }
  return out;
}

async function listEntityRecords(entityPath: string): Promise<Rec[]> {
  const out: Rec[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const query: Record<string, string> = { limit: "100" };
    if (cursor) query.cursor = cursor;
    const body = await app.call(CREATOR_PAYMENTS_APP_ID, { method: "GET", path: entityPath, query });
    if (!Array.isArray(body?.records)) throw new Error(`Invalid list response on ${entityPath}`);
    out.push(...(body.records as Rec[]));
    if (!body?.pagination?.has_more) return out;
    cursor = body.pagination.next_cursor;
    if (!cursor) throw new Error(`Pagination has_more without cursor on ${entityPath}`);
  }
  throw new Error(`Pagination exceeded 50 pages on ${entityPath}`);
}

export async function runCreatorPaymentsSync(): Promise<void> {
  const apiBase = (process.env.KYLON_API_BASE || "").replace(/\/+$/, "");
  const token = process.env.KYLON_API_TOKEN || "";
  if (!DRY_RUN && (!apiBase || !token)) throw new Error("Missing KYLON_API_BASE or KYLON_API_TOKEN");

  const appPage = (p: string) => `/workspaces/${WORKSPACE_ID}/rooms/${APP_HOME_ROOM_ID}/apps/${CREATOR_PAYMENTS_APP_ID}/p${p}`;

  async function threadPost(body: Record<string, unknown>): Promise<any> {
    if (DRY_RUN) {
      // Rehearsal logs carry shape and counts only, never creator names, emails or payout fields.
      console.log("[DRY_RUN] threadPost", JSON.stringify(dryRunShape(body)));
      return { message: { id: "dry_" + Math.random().toString(16).slice(2, 8) } };
    }
    const res = await fetch(`${apiBase}/workspaces/${WORKSPACE_ID}/rooms/${DELIVERY_ROOM_ID}/agent/threads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const raw = await res.text();
    if (!res.ok) throw new Error(`threadPost ${res.status}: ${raw.slice(0, 200)}`);
    try { return JSON.parse(raw); } catch { return {}; }
  }

  async function renameThread(root: string, title: string): Promise<void> {
    if (DRY_RUN) {
      console.log("[DRY_RUN] renameThread", JSON.stringify({ root, titleChars: title.length }));
      return;
    }
    const res = await fetch(`${apiBase}/workspaces/${WORKSPACE_ID}/rooms/${DELIVERY_ROOM_ID}/messages/${root}/thread/title`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) throw new Error(`renameThread ${root}: ${res.status}`);
  }

  const prior = await state.get();
  const st: { sent: Record<string, string>; threads: Record<string, ThreadRef> } = {
    sent: (prior?.found && (prior.state as any)?.sent) || {},
    threads: (prior?.found && (prior.state as any)?.threads) || {},
  };

  async function saveState() {
    if (DRY_RUN) return;
    const saved = await state.set(st, { schemaVersion: "2" });
    if (saved?.saved !== true) throw new Error("State failed to save; stopping to prevent duplicates");
  }

  const pays = (await listEntityRecords("/api/kylon/entities/payment_details/records")).filter(
    (r) => (r.created_at ?? "") >= CUTOFF_ISO,
  );
  const posts = (await listEntityRecords("/api/kylon/entities/post_submissions/records")).filter(
    (r) => (r.created_at ?? "") >= CUTOFF_ISO,
  );
  pays.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  posts.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const byHandle = new Map<string, { handle: string; pays: Rec[]; posts: Rec[] }>();
  const ensure = (h: string) => {
    const key = h.toLowerCase();
    if (!byHandle.has(key)) byHandle.set(key, { handle: h, pays: [], posts: [] });
    return byHandle.get(key)!;
  };
  for (const p of pays) {
    const h = normHandle(p.data.x_handle);
    if (h) ensure(h).pays.push(p);
  }
  const payById: Record<string, Rec> = Object.fromEntries(pays.map((p) => [p.record_id, p]));
  for (const p of posts) {
    let h = normHandle(p.data.x_handle);
    if (!h && p.data.payment_detail_id && payById[p.data.payment_detail_id]) {
      h = normHandle(payById[p.data.payment_detail_id].data.x_handle);
    }
    if (h) ensure(h).posts.push(p);
  }

  let created = 0;
  let replies = 0;
  let renamed = 0;

  for (const [key, group] of byHandle) {
    const cur = [...group.pays].reverse().find((p) => p.data.status !== "superseded") ?? group.pays.at(-1);
    const handle = cur ? normHandle(cur.data.x_handle) : group.handle;
    const title = buildCreatorThreadTitle(handle, cur, group.posts.length);

    let th = st.threads[key];
    if (!th) {
      const link = validHandle(handle) ? profileUrl(handle) : "";
      const head = [
        `**${validHandle(handle) ? `[@${handle}](${link})` : safeText(handle)}**`,
        cur ? `Payout record: [open in App](${appPage(`/team/payments/${cur.record_id}`)})` : "Payout record: not submitted yet",
        `Posts submitted: ${group.posts.length}`,
      ].join("\n");
      const withMentions = NOTIFY_USER_IDS.length > 0 ? `${head}\n\n${NOTIFY_USER_IDS.map((u) => "@" + u).join(" ")}` : head;
      const posted = await threadPost({ text: withMentions, ...(NOTIFY_USER_IDS.length > 0 ? { mentions: NOTIFY_USER_IDS } : {}) });
      const root = String(posted?.root_message_id ?? posted?.message?.id ?? posted?.id ?? "");
      if (!root) throw new Error(`Missing thread root id for ${handle}`);
      th = st.threads[key] = { root, title: "", handle };
      await saveState();
      created++;
    }

    for (const p of group.pays) {
      const sentKey = `paythread:${p.record_id}`;
      if (st.sent[sentKey]) continue;
      const body = `${formatSubmissionDetails(p.data)}\n\n[View in App](${appPage(`/team/payments/${p.record_id}`)})`;
      await threadPost({ target_type: "message", target_id: th.root, text: body });
      st.sent[sentKey] = th.root;
      await saveState();
      replies++;
    }

    for (const p of group.posts) {
      const sentKey = `post:${p.record_id}`;
      if (st.sent[sentKey]) continue;
      const body = [
        "**Live post link submitted**",
        `Post: ${safeUrlLink(p.data.post_url)}`,
        "Verify the live deliverable before releasing payment.",
      ].join("\n");
      await threadPost({ target_type: "message", target_id: th.root, text: body });
      st.sent[sentKey] = th.root;
      await saveState();
      replies++;
    }

    if (th.title !== title) {
      await renameThread(th.root, title);
      th.title = title;
      th.handle = handle;
      await saveState();
      renamed++;
    }
  }

  console.log(JSON.stringify({ dryRun: DRY_RUN, creators: byHandle.size, created, replies, renamed }));
}
