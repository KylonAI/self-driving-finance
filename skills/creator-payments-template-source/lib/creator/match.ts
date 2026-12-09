import "server-only";

import { queryRows, type DbRow } from "@/lib/db";
import { checkXPost, LAUNCH_POST_IDS, type XCheck } from "./x-check";

export type MatchVerdict = "ready" | "check" | "no_post" | "no_payment" | "paid";

export interface MatchPost {
  id: string;
  url: string;
  status: string;
  submitted_at: string | null;
  check: XCheck;
  issues: string[];
}

export interface MatchRow {
  handle: string;
  handle_key: string;
  full_name: string | null;
  payment: null | {
    id: string;
    status: string;
    fee_usd: number | null;
    method: string | null;
    submitted_at: string | null;
    deposit_paid_on: string | null;
    final_paid_on: string | null;
  };
  posts: MatchPost[];
  verdict: MatchVerdict;
  issues: string[];
}

function iso(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function day(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function postIssues(handleKey: string, check: XCheck): string[] {
  const issues: string[] = [];
  if (check.state === "not_x") issues.push("Not an X post link");
  else if (check.state === "not_found") issues.push("Post not found on X (deleted, private or wrong link)");
  else if (check.state === "error") issues.push("Could not reach X, recheck later");
  else {
    if (check.author && check.author.toLowerCase() !== handleKey) issues.push(`Posted by @${check.author}, not this creator`);
    if (!check.quoted_id) issues.push("Not a quote post");
    else if (!LAUNCH_POST_IDS.has(check.quoted_id)) issues.push(`Quotes @${check.quoted_author ?? "unknown"}, not the launch post`);
  }
  return issues;
}

export async function buildMatchRows(fresh = false): Promise<MatchRow[]> {
  const payments = await queryRows<DbRow>(
    "SELECT id, x_handle, handle_key, full_name, status, agreed_fee_usd, payment_method, created_at, deposit_paid_on, final_paid_on FROM payment_details ORDER BY created_at DESC",
  );
  const posts = await queryRows<DbRow>(
    "SELECT id, x_handle, handle_key, post_url, status, created_at, payment_detail_id FROM post_submissions ORDER BY created_at DESC",
  );

  const rows = new Map<string, MatchRow>();
  const ensure = (key: string, handle: string): MatchRow => {
    let row = rows.get(key);
    if (!row) {
      row = { handle, handle_key: key, full_name: null, payment: null, posts: [], verdict: "no_post", issues: [] };
      rows.set(key, row);
    }
    return row;
  };

  // Latest non-superseded payment per handle; fall back to the latest superseded one.
  for (const p of payments) {
    const key = String(p.handle_key);
    const row = ensure(key, String(p.x_handle));
    const current = row.payment;
    const isSuperseded = p.status === "superseded";
    if (current && (current.status !== "superseded" || isSuperseded)) continue;
    row.handle = String(p.x_handle);
    row.full_name = p.full_name ? String(p.full_name) : null;
    row.payment = {
      id: String(p.id),
      status: String(p.status),
      fee_usd: p.agreed_fee_usd == null ? null : Number(p.agreed_fee_usd),
      method: p.payment_method ? String(p.payment_method) : null,
      submitted_at: iso(p.created_at),
      deposit_paid_on: day(p.deposit_paid_on),
      final_paid_on: day(p.final_paid_on),
    };
  }

  const checks = await mapLimit(posts, 6, (p) => checkXPost(String(p.post_url), fresh));
  posts.forEach((p, i) => {
    const key = String(p.handle_key);
    const row = ensure(key, String(p.x_handle));
    const check = checks[i];
    row.posts.push({
      id: String(p.id),
      url: String(p.post_url),
      status: String(p.status),
      submitted_at: iso(p.created_at),
      check,
      issues: postIssues(key, check),
    });
  });

  for (const row of rows.values()) {
    const goodPost = row.posts.find((p) => p.check.state === "live" && p.issues.length === 0);
    if (!row.payment) {
      row.verdict = "no_payment";
      row.issues.push("Post submitted but no payment details");
    } else if (row.payment.status === "paid_in_full") {
      row.verdict = "paid";
    } else if (!row.posts.length) {
      row.verdict = "no_post";
    } else if (goodPost) {
      row.verdict = "ready";
    } else {
      row.verdict = "check";
      row.issues.push(...(row.posts[0]?.issues ?? []));
    }
    if (row.payment?.status === "needs_fix") row.issues.push("Payment details marked Needs fix");
  }

  const order: Record<MatchVerdict, number> = { check: 0, no_payment: 1, ready: 2, no_post: 3, paid: 4 };
  return [...rows.values()].sort(
    (a, b) => order[a.verdict] - order[b.verdict] || a.handle.localeCompare(b.handle, "en", { sensitivity: "base" }),
  );
}
