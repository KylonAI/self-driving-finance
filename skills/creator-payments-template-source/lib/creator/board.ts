import "server-only";

import { queryRows, type DbRow } from "@/lib/db";

/**
 * Live payment board: every paid creator for the active launch campaign with posting status,
 * payment details status and the Vendor Payments request, computed on each request from:
 * launch_roster (confirmed roster), x_quote_posts (10-minute X sync), post_submissions and payment_details
 * (creator portal), vp_tickets (10-minute mirror of Vendor Payments). Bank account numbers never leave the server.
 */

export type BoardGroup = "chase" | "ready" | "inflight" | "waiting" | "paid";
export type PostState = "quote" | "link" | "none";

export interface BoardTicket {
  ref_no: number | null;
  status: string;
  amount: number | null;
  currency: string | null;
  next_step: string | null;
}

export interface BoardPerson {
  handle: string;
  handle_key: string;
  tier: "core" | "partner";
  source: string;
  direct: boolean;
  fee_usd: number | null;
  post: { state: PostState; url: string | null; posted_at: string | null };
  payment: null | {
    id: string;
    method: string | null;
    status: string;
    country: string | null;
    missing: string[];
    submitted_at: string | null;
  };
  tickets: BoardTicket[];
  group: BoardGroup;
}

export interface BoardSummary {
  direct: number;
  direct_posted: number;
  direct_payment: number;
  direct_ticket: number;
  direct_paid: number;
  direct_fee_usd: number;
  agency: number;
  agency_posted: number;
  partner: number;
  partner_posted: number;
}

export interface Board {
  generated_at: string;
  x_synced_at: string | null;
  vp_synced_at: string | null;
  summary: BoardSummary;
  people: BoardPerson[];
}

const TEST_HANDLES = new Set(["1234", "test"]);
const TICKETS_SINCE = process.env.VP_TICKETS_SINCE || "2026-01-01";

function filled(v: unknown) {
  return v != null && String(v).trim() !== "";
}

function iso(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function missingFields(p: DbRow): string[] {
  const miss: string[] = [];
  const method = p.payment_method;
  if (method === "bank_transfer") {
    if (!filled(p.bank_account_holder)) miss.push("account holder");
    if (!filled(p.bank_name)) miss.push("bank name");
    if (!filled(p.account_number)) miss.push("account number");
    if (!filled(p.bank_country)) miss.push("bank country");
    if (!filled(p.swift_bic) && !filled(p.local_code)) miss.push("SWIFT/routing code");
  } else if (method === "paypal") {
    if (!filled(p.paypal_invoice_url) && !filled(p.email)) miss.push("PayPal invoice");
  } else if (method === "stripe") {
    if (!filled(p.stripe_link_deposit) && !filled(p.stripe_link_final) && !filled(p.stripe_email)) miss.push("Stripe link");
  } else {
    miss.push("payment method");
  }
  return miss;
}

function groupOf(p: Pick<BoardPerson, "post" | "payment" | "tickets">): BoardGroup {
  const posted = p.post.state !== "none";
  if (p.tickets.length && p.tickets.every((t) => t.status === "paid")) return "paid";
  if (posted && !p.payment) return "chase";
  if (posted && p.payment && !p.tickets.length) return "ready";
  if (p.tickets.length) return "inflight";
  return "waiting";
}

export async function buildBoard(): Promise<Board> {
  const [roster, quotes, posts, pays, tickets, xRun, vpRun] = await Promise.all([
    queryRows<DbRow>("SELECT handle, handle_key, tier, source, fee_usd FROM launch_roster"),
    queryRows<DbRow>(
      "SELECT DISTINCT ON (handle_key) tweet_id, handle, handle_key, posted_at FROM x_quote_posts ORDER BY handle_key, posted_at ASC NULLS LAST",
    ),
    queryRows<DbRow>("SELECT handle_key, post_url, created_at FROM post_submissions ORDER BY created_at ASC"),
    queryRows<DbRow>(
      `SELECT id, x_handle, handle_key, status, agreed_fee_usd, payment_method, email, country, bank_account_holder, bank_name,
              bank_country, account_number, swift_bic, local_code, stripe_link_deposit, stripe_link_final, stripe_email,
              paypal_invoice_url, created_at
       FROM payment_details ORDER BY created_at ASC`,
    ),
    queryRows<DbRow>(
      `SELECT ref_no, handle_key, status, amount, currency, next_step FROM vp_tickets
       WHERE handle_key IS NOT NULL AND status <> 'closed' AND (requested_on IS NULL OR requested_on >= ?)
       ORDER BY ref_no ASC NULLS LAST`,
      [TICKETS_SINCE],
    ),
    queryRows<DbRow>("SELECT synced_at FROM x_sync_runs ORDER BY synced_at DESC LIMIT 1"),
    queryRows<DbRow>("SELECT synced_at FROM vp_sync_runs ORDER BY synced_at DESC LIMIT 1"),
  ]);

  // Latest non-superseded payment details per handle; a superseded row only counts when it is the only one.
  const payBy = new Map<string, DbRow>();
  for (const p of pays) {
    const key = String(p.handle_key ?? "").replace(/^@/, "").toLowerCase();
    if (!key || TEST_HANDLES.has(key)) continue;
    if (p.status === "superseded" && payBy.has(key)) continue;
    payBy.set(key, p);
  }
  const quoteBy = new Map(quotes.map((q) => [String(q.handle_key), q]));
  const linkBy = new Map<string, DbRow>();
  for (const p of posts) {
    const key = String(p.handle_key ?? "").toLowerCase();
    if (key && !linkBy.has(key)) linkBy.set(key, p);
  }
  const ticketsBy = new Map<string, BoardTicket[]>();
  for (const t of tickets) {
    const key = String(t.handle_key);
    const list = ticketsBy.get(key) ?? [];
    list.push({
      ref_no: numOrNull(t.ref_no),
      status: String(t.status),
      amount: numOrNull(t.amount),
      currency: t.currency ? String(t.currency) : null,
      next_step: t.next_step ? String(t.next_step) : null,
    });
    ticketsBy.set(key, list);
  }

  const base: { handle: string; handle_key: string; tier: "core" | "partner"; source: string; fee_usd: number | null }[] = roster.map((r) => ({
    handle: String(r.handle),
    handle_key: String(r.handle_key),
    tier: r.tier === "partner" ? "partner" : "core",
    source: r.source ? String(r.source) : "Direct",
    fee_usd: numOrNull(r.fee_usd),
  }));
  const onRoster = new Set(base.map((b) => b.handle_key));
  // Anyone who filled in payment details without being on the confirmed roster is a direct deal too.
  for (const [key, p] of payBy) {
    if (!onRoster.has(key)) base.push({ handle: String(p.x_handle).replace(/^@/, ""), handle_key: key, tier: "core", source: "Direct", fee_usd: numOrNull(p.agreed_fee_usd) });
  }

  const people: BoardPerson[] = base.map((b) => {
    const q = quoteBy.get(b.handle_key);
    const link = linkBy.get(b.handle_key);
    const post: BoardPerson["post"] = q
      ? { state: "quote", url: `https://x.com/${q.handle}/status/${q.tweet_id}`, posted_at: iso(q.posted_at) }
      : link
        ? { state: "link", url: String(link.post_url), posted_at: iso(link.created_at) }
        : { state: "none", url: null, posted_at: null };
    const p = payBy.get(b.handle_key);
    const payment: BoardPerson["payment"] = p
      ? {
          id: String(p.id),
          method: p.payment_method ? String(p.payment_method) : null,
          status: String(p.status),
          country: p.bank_country ? String(p.bank_country) : p.country ? String(p.country) : null,
          missing: missingFields(p),
          submitted_at: iso(p.created_at),
        }
      : null;
    const direct = b.source === "Direct";
    const ts = direct ? (ticketsBy.get(b.handle_key) ?? []) : [];
    const person = { ...b, direct, post, payment, tickets: ts, group: "waiting" as BoardGroup };
    person.group = groupOf(person);
    return person;
  });

  const direct = people.filter((p) => p.direct);
  const agency = people.filter((p) => p.tier === "core" && !p.direct);
  const partner = people.filter((p) => p.tier === "partner");
  const posted = (p: BoardPerson) => p.post.state !== "none";
  return {
    generated_at: new Date().toISOString(),
    x_synced_at: xRun[0] ? iso(xRun[0].synced_at) : null,
    vp_synced_at: vpRun[0] ? iso(vpRun[0].synced_at) : null,
    summary: {
      direct: direct.length,
      direct_posted: direct.filter(posted).length,
      direct_payment: direct.filter((p) => p.payment).length,
      direct_ticket: direct.filter((p) => p.tickets.length).length,
      direct_paid: direct.filter((p) => p.group === "paid").length,
      direct_fee_usd: direct.reduce((a, p) => a + (p.fee_usd ?? 0), 0),
      agency: agency.length,
      agency_posted: agency.filter(posted).length,
      partner: partner.length,
      partner_posted: partner.filter(posted).length,
    },
    people,
  };
}
