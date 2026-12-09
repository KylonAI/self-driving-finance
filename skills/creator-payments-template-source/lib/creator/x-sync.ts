import "server-only";

import { executeQuery, queryRows, type DbRow } from "@/lib/db";

export interface XSyncPostInput {
  tweet_id: string;
  handle: string;
  quoted_post_id: string;
  posted_at?: string | null;
  views?: number | null;
  likes?: number | null;
}

export interface RosterStatus {
  handle: string;
  handle_key: string;
  tier: "core" | "partner";
  source: string | null;
  fee_usd: number | null;
  quote_url: string | null;
  quote_posted_at: string | null;
  quote_views: number | null;
}

export interface QuoteMixGroup {
  key: "direct" | "agency" | "unpaid";
  accounts: number;
  posts: number;
  views: number;
  by_source: { source: string; accounts: number }[];
  top: { handle: string; views: number; source: string }[];
}

export interface XSyncSummary {
  synced_at: string | null;
  complete: boolean;
  roster: RosterStatus[];
  quoted_handles: string[];
  quote_mix: QuoteMixGroup[];
}

const ID_RE = /^\d{5,25}$/;
const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function iso(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function validatePosts(raw: unknown): { posts: XSyncPostInput[]; errors: string[] } {
  const errors: string[] = [];
  const posts: XSyncPostInput[] = [];
  if (!Array.isArray(raw)) return { posts, errors: ["posts must be an array"] };
  raw.forEach((p, i) => {
    const o = (p ?? {}) as Record<string, unknown>;
    const tweet_id = String(o.tweet_id ?? "");
    const handle = String(o.handle ?? "").replace(/^@/, "");
    const quoted_post_id = String(o.quoted_post_id ?? "");
    if (!ID_RE.test(tweet_id) || !HANDLE_RE.test(handle) || !ID_RE.test(quoted_post_id)) {
      errors.push(`posts[${i}] needs tweet_id, handle and quoted_post_id`);
      return;
    }
    posts.push({ tweet_id, handle, quoted_post_id, posted_at: iso(o.posted_at), views: num(o.views), likes: num(o.likes) });
  });
  return { posts, errors };
}

/** Upsert one sync batch by tweet_id and record the run. */
export async function saveSync(posts: XSyncPostInput[], complete: boolean): Promise<{ synced_at: string; saved: number }> {
  const now = new Date().toISOString();
  for (let i = 0; i < posts.length; i += 200) {
    const chunk = posts.slice(i, i + 200);
    const values: string[] = [];
    const params: (string | number | null)[] = [];
    for (const p of chunk) {
      values.push("(?, ?, ?, ?, ?, ?, ?, ?, ?)");
      params.push(p.tweet_id, p.handle, p.handle.toLowerCase(), p.quoted_post_id, p.posted_at ?? null, p.views ?? null, p.likes ?? null, now, now);
    }
    await executeQuery(
      `INSERT INTO x_quote_posts (tweet_id, handle, handle_key, quoted_post_id, posted_at, views, likes, first_seen_at, last_seen_at)
       VALUES ${values.join(", ")}
       ON CONFLICT (tweet_id) DO UPDATE SET handle = EXCLUDED.handle, handle_key = EXCLUDED.handle_key,
         posted_at = COALESCE(EXCLUDED.posted_at, x_quote_posts.posted_at), views = COALESCE(EXCLUDED.views, x_quote_posts.views),
         likes = COALESCE(EXCLUDED.likes, x_quote_posts.likes), last_seen_at = EXCLUDED.last_seen_at`,
      params,
    );
  }
  await executeQuery("INSERT INTO x_sync_runs (synced_at, quote_count, complete) VALUES (?, ?, ?)", [now, posts.length, complete]);
  return { synced_at: now, saved: posts.length };
}

export async function xSyncSummary(): Promise<XSyncSummary> {
  const [run] = await queryRows<DbRow>("SELECT synced_at, complete FROM x_sync_runs ORDER BY synced_at DESC LIMIT 1");
  const syncedAt = run ? iso(run.synced_at) : null;
  const roster = await queryRows<DbRow>("SELECT handle, handle_key, tier, source, fee_usd FROM launch_roster ORDER BY tier, handle_key");
  // The Automation only fetches new quotes each run, so every quote ever seen counts (earliest one per handle).
  const quotes = await queryRows<DbRow>(
    "SELECT DISTINCT ON (handle_key) tweet_id, handle, handle_key, posted_at, views FROM x_quote_posts ORDER BY handle_key, posted_at ASC NULLS LAST",
  );
  const byKey = new Map(quotes.map((q) => [String(q.handle_key), q]));
  const quoteMix = await buildQuoteMix(roster);
  return {
    quote_mix: quoteMix,
    synced_at: syncedAt,
    complete: Boolean(run),
    quoted_handles: [...byKey.keys()],
    roster: roster.map((r) => {
      const q = byKey.get(String(r.handle_key));
      return {
        handle: String(r.handle),
        handle_key: String(r.handle_key),
        tier: r.tier === "partner" ? "partner" : "core",
        source: r.source ? String(r.source) : null,
        fee_usd: r.fee_usd == null ? null : Number(r.fee_usd),
        quote_url: q ? `https://x.com/${q.handle}/status/${q.tweet_id}` : null,
        quote_posted_at: q ? iso(q.posted_at) : null,
        quote_views: q ? num(q.views) : null,
      };
    }),
  };
}

/**
 * Every account that quoted the launch post, split three ways:
 * direct = picked roster with source Direct, or anyone who filled in payment details and is not on an agency roster;
 * agency = partner roster or core roster sourced through an agency; unpaid = everyone else.
 */
async function buildQuoteMix(roster: DbRow[]): Promise<QuoteMixGroup[]> {
  const agg = await queryRows<DbRow>(
    `SELECT handle_key, MAX(handle) AS handle, COUNT(*) AS posts, COALESCE(SUM(views), 0) AS views
     FROM x_quote_posts GROUP BY handle_key`,
  );
  const paid = await queryRows<DbRow>("SELECT DISTINCT handle_key FROM payment_details");
  const paidSet = new Set(paid.map((r) => String(r.handle_key)));
  const rosterByKey = new Map(roster.map((r) => [String(r.handle_key), r]));
  const groups: Record<QuoteMixGroup["key"], { accounts: number; posts: number; views: number; src: Map<string, number>; list: { handle: string; views: number; source: string }[] }> = {
    direct: { accounts: 0, posts: 0, views: 0, src: new Map(), list: [] },
    agency: { accounts: 0, posts: 0, views: 0, src: new Map(), list: [] },
    unpaid: { accounts: 0, posts: 0, views: 0, src: new Map(), list: [] },
  };
  for (const q of agg) {
    const key = String(q.handle_key);
    const r = rosterByKey.get(key);
    let group: QuoteMixGroup["key"] = "unpaid";
    let source = "Unpaid";
    if (r && r.tier === "partner") {
      group = "agency";
      source = "Partner";
    } else if (r && r.source && r.source !== "Direct") {
      group = "agency";
      source = String(r.source);
    } else if (r || paidSet.has(key)) {
      group = "direct";
      source = r ? "Picked, direct" : "Payment details";
    }
    const g = groups[group];
    const views = num(q.views) ?? 0;
    g.accounts += 1;
    g.posts += num(q.posts) ?? 0;
    g.views += views;
    g.src.set(source, (g.src.get(source) ?? 0) + 1);
    g.list.push({ handle: String(q.handle), views, source });
  }
  return (Object.keys(groups) as QuoteMixGroup["key"][]).map((k) => ({
    key: k,
    accounts: groups[k].accounts,
    posts: groups[k].posts,
    views: groups[k].views,
    by_source: [...groups[k].src.entries()].map(([source, accounts]) => ({ source, accounts })).sort((a, b) => b.accounts - a.accounts),
    top: groups[k].list.sort((a, b) => b.views - a.views).slice(0, 3),
  }));
}
