"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ExternalLink, RefreshCw, X as XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowsSkeleton, StatusPill, formatDate, money } from "@/components/team-bits";
import { cn } from "@/lib/utils";
import { queryKeys } from "@/lib/query-keys";
import { AdminOnlyError, fetchMatch, useMatch, type MatchRow } from "@/lib/creator/team-client";
import { buildUrlStateHref, readUrlState } from "@/lib/url-state";
import { PaymentFunnel } from "@/components/payment-funnel";

const VIEWS = ["all", "ready", "check", "no_post", "no_payment", "paid"] as const;
type View = (typeof VIEWS)[number];

const VERDICT: Record<MatchRow["verdict"], { label: string; tone: string }> = {
  ready: { label: "Ready to pay", tone: "bg-[var(--palette-kylon-bg)] text-[var(--palette-kylon-fg)]" },
  check: { label: "Check post", tone: "bg-[var(--destructive-subtle)] text-[var(--destructive)]" },
  no_post: { label: "Waiting for post", tone: "bg-[var(--muted)] text-muted-foreground" },
  no_payment: { label: "No payment details", tone: "bg-[var(--palette-orange-bg)] text-[var(--warning)]" },
  paid: { label: "Paid", tone: "bg-[var(--palette-purple-bg)] text-[var(--palette-purple-fg)]" },
};

const VIEW_LABEL: Record<View, string> = {
  all: "All",
  ready: "Ready to pay",
  check: "Check post",
  no_post: "Waiting for post",
  no_payment: "No payment details",
  paid: "Paid",
};

function methodLabel(method: string | null) {
  if (method === "paypal") return "PayPal";
  if (method === "stripe") return "Stripe";
  if (method === "bank_transfer") return "Bank transfer";
  return "";
}

function timeAgo(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function CheckLine({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      {ok ? (
        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--palette-kylon-fg)]" aria-label="Pass" />
      ) : (
        <XIcon className="mt-0.5 size-3.5 shrink-0 text-[var(--destructive)]" aria-label="Fail" />
      )}
      <span>{children}</span>
    </li>
  );
}

function PostCell({ row, launchIds }: { row: MatchRow; launchIds: Set<string> }) {
  const post = row.posts[0];
  if (!post) return <p className="text-body-sm text-muted-foreground">No post submitted</p>;
  const c = post.check;
  return (
    <div className="min-w-0">
      <a href={post.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 text-body-sm text-[#3a4a4e] hover:underline">
        <ExternalLink className="size-3.5 shrink-0" />
        <span className="truncate">{post.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "")}</span>
      </a>
      <p className="mt-0.5 text-body-sm text-muted-foreground">Submitted {timeAgo(post.submitted_at)}</p>
      {row.posts.length > 1 ? <p className="text-body-sm text-muted-foreground">+{row.posts.length - 1} earlier link(s)</p> : null}
      <ul className="mt-2 grid gap-1 text-body-sm">
        {c.state === "live" ? (
          <>
            <CheckLine ok>Live on X{c.posted_at ? `, posted ${timeAgo(c.posted_at)}` : ""}{c.likes != null ? ` · ${c.likes} likes` : ""}</CheckLine>
            <CheckLine ok={!!c.author && c.author.toLowerCase() === row.handle_key}>
              {c.author && c.author.toLowerCase() === row.handle_key ? "Posted by this creator" : `Posted by @${c.author}`}
            </CheckLine>
            <CheckLine ok={!!c.quoted_id && launchIds.has(c.quoted_id)}>
              {!c.quoted_id ? "Not a quote post" : launchIds.has(c.quoted_id) ? "Quotes the launch post" : `Quotes @${c.quoted_author ?? "unknown"}, not the launch post`}
            </CheckLine>
          </>
        ) : (
          <CheckLine ok={false}>{post.issues[0] ?? "Not checked"}</CheckLine>
        )}
      </ul>
    </div>
  );
}

function MatchTable({ rows, launchIds }: { rows: MatchRow[]; launchIds: Set<string> }) {
  if (!rows.length) return <p className="py-16 text-center text-body-md text-muted-foreground">Nobody in this group right now.</p>;
  return (
    <div className="overflow-hidden rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      <div className="hidden grid-cols-[1.1fr_1fr_1.8fr_140px] gap-4 border-b border-[color:var(--line-soft)] px-4 py-2.5 text-label-sm text-muted-foreground lg:grid">
        <span>Creator</span>
        <span>Payment details</span>
        <span>Submitted post</span>
        <span className="justify-self-end">Result</span>
      </div>
      <ul className="divide-y divide-[color:var(--line-soft)]">
        {rows.map((row) => (
          <li key={row.handle_key} className="grid gap-3 px-4 py-4 lg:grid-cols-[1.1fr_1fr_1.8fr_140px] lg:gap-4">
            <div className="flex min-w-0 items-start justify-between gap-3 lg:block">
              <div className="min-w-0">
                <a href={`https://x.com/${row.handle}`} target="_blank" rel="noreferrer" className="truncate text-label-md hover:underline">@{row.handle}</a>
                {row.full_name ? <p className="truncate text-body-sm text-muted-foreground">{row.full_name}</p> : null}
              </div>
              <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-label-sm whitespace-nowrap lg:hidden", VERDICT[row.verdict].tone)}>
                {VERDICT[row.verdict].label}
              </span>
            </div>
            <div className="min-w-0">
              {row.payment ? (
                <>
                  <p className="text-body-md">
                    {money(row.payment.fee_usd)}
                    <span className="text-body-sm text-muted-foreground"> · {methodLabel(row.payment.method)}</span>
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusPill kind="payment" value={row.payment.status} />
                    <Link href={`/team/payments/${row.payment.id}`} className="text-body-sm text-[#3a4a4e] underline-offset-4 hover:underline">Open</Link>
                  </div>
                  <p className="mt-1 text-body-sm text-muted-foreground">Submitted {formatDate(row.payment.submitted_at)}</p>
                </>
              ) : (
                <p className="text-body-sm text-[var(--warning)]">No payment details</p>
              )}
            </div>
            <PostCell row={row} launchIds={launchIds} />
            <div className="hidden justify-self-end lg:block">
              <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-label-sm whitespace-nowrap", VERDICT[row.verdict].tone)}>
                {VERDICT[row.verdict].label}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdminOnly() {
  return (
    <div className="mx-auto max-w-md px-5 pt-24 text-center">
      <h1 className="text-headline-lg">Admins only</h1>
      <p className="mt-3 text-body-md text-muted-foreground">The payment vs post check is limited to the people who approve creator payouts.</p>
      <Link href="/team" className="mt-6 inline-block text-body-md underline underline-offset-4">Back to team view</Link>
    </div>
  );
}

function MatchPage() {
  const params = useSearchParams();
  const pathname = usePathname();
  const view = readUrlState<View>(new URLSearchParams(params.toString()), "view", VIEWS, "all");
  const { data, isLoading, error } = useMatch();
  const qc = useQueryClient();
  const [rechecking, setRechecking] = useState(false);

  if (error instanceof AdminOnlyError) return <AdminOnly />;

  const rows = data?.rows ?? [];
  const launchIds = new Set(data?.launch_post_ids ?? []);
  const counts = Object.fromEntries(VIEWS.map((v) => [v, v === "all" ? rows.length : rows.filter((r) => r.verdict === v).length])) as Record<View, number>;
  const shown = view === "all" ? rows : rows.filter((r) => r.verdict === view);

  async function recheck() {
    setRechecking(true);
    try {
      qc.setQueryData(queryKeys.team.match(), await fetchMatch(true));
    } finally {
      setRechecking(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10 pb-24">
      <Link href="/team" className="inline-flex items-center gap-1.5 text-body-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Team view
      </Link>
      <Link href="/team/board" className="ml-4 text-body-sm text-[#3a4a4e] underline underline-offset-4">Launch payment board</Link>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-headline-lg">Payment vs post check</h1>
          <p className="mt-1 max-w-2xl text-body-md text-muted-foreground">
            Each creator's payment details next to the post they submitted. Posts are checked on X: live, posted by the same handle, and quoting the launch post.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data ? <span className="text-body-sm text-muted-foreground">Checked {timeAgo(data.checked_at)}</span> : null}
          <Button variant="outline" size="sm" onClick={recheck} disabled={rechecking || isLoading} className="bg-white">
            <RefreshCw className={cn("size-3.5", rechecking && "animate-spin")} /> Recheck X
          </Button>
        </div>
      </div>

      {error ? null : <PaymentFunnel rows={rows} xSync={data?.x_sync ?? null} loading={isLoading} />}

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Filter by result">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={buildUrlStateHref({ pathname, search: params.toString() }, { view: v === "all" ? null : v }) as never}
            replace
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-label-sm",
              view === v ? "border-[#0d0c0b] bg-[#0d0c0b] text-white" : "border-[#3a251929] bg-white text-[#3a4a4e] hover:bg-[#fcf9f3]",
            )}
          >
            {VIEW_LABEL[v]}
            <span className={cn("tabular-nums", view === v ? "text-white/70" : "text-muted-foreground")}>{isLoading ? "–" : counts[v]}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-4">
        {isLoading ? <RowsSkeleton /> : error ? <p className="text-body-md text-destructive">Could not load the check.</p> : <MatchTable rows={shown} launchIds={launchIds} />}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <MatchPage />
    </Suspense>
  );
}
