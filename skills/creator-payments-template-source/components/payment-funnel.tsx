"use client";

import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import type { MatchRow, QuoteMixGroup, XSyncSummary } from "@/lib/creator/team-client";

const funnelConfig = { count: { label: "Creators" } } satisfies ChartConfig;
const rosterConfig = {
  posted: { label: "Posted", color: "var(--palette-kylon-fg)" },
  waiting: { label: "Not yet", color: "#e4e6dc" },
} satisfies ChartConfig;

const mixConfig = {
  accounts: { label: "Accounts", color: "var(--palette-kylon-fg)" },
  views: { label: "Views (K)", color: "var(--chart-3)" },
} satisfies ChartConfig;
const MIX_LABEL: Record<QuoteMixGroup["key"], string> = { direct: "Ours (direct)", agency: "Paid via agency", unpaid: "Unpaid" };

function kViews(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

function QuoteMix({ mix, loading }: { mix: QuoteMixGroup[]; loading: boolean }) {
  const total = mix.reduce((a, g) => a + g.accounts, 0);
  const posts = mix.reduce((a, g) => a + g.posts, 0);
  const data = mix.map((g) => ({ group: MIX_LABEL[g.key], accounts: g.accounts, views: Math.round(g.views / 100) / 10 }));
  return (
    <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5" aria-label="Who quoted the launch post">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-headline-sm">Who quoted the launch post</h2>
        <span className="text-body-sm text-muted-foreground">{loading ? "" : `${total} accounts, ${posts} quotes`}</span>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,320px)_1fr] lg:items-start">
        <dl className="grid gap-y-4">
          {mix.map((g) => (
            <div key={g.key}>
              <Stat label={MIX_LABEL[g.key]} value={loading ? "–" : g.accounts} sub={loading ? undefined : `${pct(g.accounts, total)} · ${kViews(g.views)} views`} size="md" />
              {!loading && g.key === "agency" && g.by_source.length ? (
                <p className="mt-0.5 text-body-sm text-muted-foreground">{g.by_source.map((s) => `${s.source} ${s.accounts}`).join(" · ")}</p>
              ) : null}
              {!loading && g.top.length ? (
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-body-sm">
                  {g.top.map((t) => (
                    <a key={t.handle} href={`https://x.com/${t.handle}`} target="_blank" rel="noreferrer" className="text-[#3a4a4e] hover:underline">
                      @{t.handle} {kViews(t.views)}
                    </a>
                  ))}
                </p>
              ) : null}
            </div>
          ))}
        </dl>
        <ChartContainer config={mixConfig} className="aspect-auto h-[220px] w-full" initialDimension={{ width: 600, height: 220 }}>
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 8 }} barCategoryGap={24}>
            <XAxis dataKey="group" tickLine={false} axisLine={false} />
            <YAxis hide allowDecimals={false} />
            <Bar dataKey="accounts" fill="var(--color-accounts)" radius={4} isAnimationActive={false}>
              <LabelList dataKey="accounts" position="top" className="fill-foreground text-label-sm" />
            </Bar>
            <Bar dataKey="views" fill="var(--color-views)" radius={4} isAnimationActive={false}>
              <LabelList dataKey="views" position="top" className="fill-muted-foreground text-label-sm" formatter={(v: unknown) => `${v}K views`} />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
    </section>
  );
}

function pct(n: number, d: number) {
  return d ? `${Math.round((n / d) * 100)}%` : "0%";
}

function timeLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function Stat({ label, value, sub, size = "lg" }: { label: string; value: React.ReactNode; sub?: string; size?: "lg" | "md" }) {
  return (
    <div>
      <dt className="text-label-sm text-muted-foreground">{label}</dt>
      <dd className={size === "lg" ? "mt-1 text-headline-lg tabular-nums" : "mt-1 text-headline-md tabular-nums"}>
        {value}
        {sub ? <span className="ml-1.5 text-body-md text-muted-foreground">{sub}</span> : null}
      </dd>
    </div>
  );
}

/** Handles that posted on X: quoted the launch post in the latest sync, or submitted a live post themselves. */
function postedOnX(rows: MatchRow[], x: XSyncSummary | null) {
  const set = new Set(x?.quoted_handles ?? []);
  for (const r of rows) if (r.posts.some((p) => p.check.state === "live" && p.check.author?.toLowerCase() === r.handle_key)) set.add(r.handle_key);
  return set;
}

export function PaymentFunnel({ rows, xSync, loading }: { rows: MatchRow[]; xSync: XSyncSummary | null; loading: boolean }) {
  const onX = postedOnX(rows, xSync);
  const filled = rows.filter((r) => r.payment);
  const filledOnX = filled.filter((r) => onX.has(r.handle_key));
  const submitted = filled.filter((r) => r.posts.length > 0);
  const verified = filled.filter((r) => r.posts.some((p) => p.check.state === "live" && p.issues.length === 0));
  const postNoPayment = rows.filter((r) => !r.payment).length;

  const roster = xSync?.roster ?? [];
  const core = roster.filter((r) => r.tier === "core");
  const partner = roster.filter((r) => r.tier === "partner");
  const corePosted = core.filter((r) => onX.has(r.handle_key));
  const partnerPosted = partner.filter((r) => onX.has(r.handle_key));
  const coreWaiting = core.filter((r) => !onX.has(r.handle_key));
  const hasSync = Boolean(xSync?.synced_at);

  const rosterData = [
    { group: "Core tier", posted: corePosted.length, waiting: core.length - corePosted.length },
    { group: "Partner tier", posted: partnerPosted.length, waiting: partner.length - partnerPosted.length },
  ];
  const funnel = [
    { step: "Payment details in", count: filled.length, fill: "var(--palette-kylon-fg)" },
    { step: "Posted on X", count: filledOnX.length, fill: "var(--chart-3)" },
    { step: "Post link submitted", count: submitted.length, fill: "var(--chart-2)" },
    { step: "Post verified on X", count: verified.length, fill: "var(--chart-1)" },
  ];
  const dash = loading ? "–" : null;

  return (
    <div className="mt-6 grid gap-4">
      <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5" aria-label="Confirmed creators posted on X">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-headline-sm">Confirmed creators posted on X</h2>
          <span className="text-body-sm text-muted-foreground">
            {loading ? "" : hasSync ? `Synced from X ${timeLabel(xSync?.synced_at ?? null)}, every 10 minutes` : "Waiting for the first X sync"}
          </span>
        </div>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,320px)_1fr] lg:items-center">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Stat label="Core tier posted" value={dash ?? `${corePosted.length}/${core.length}`} sub={loading ? undefined : pct(corePosted.length, core.length)} />
            <Stat label="Partner tier posted" value={dash ?? `${partnerPosted.length}/${partner.length}`} sub={loading ? undefined : pct(partnerPosted.length, partner.length)} />
          </dl>
          <ChartContainer config={rosterConfig} className="aspect-auto h-[112px] w-full" initialDimension={{ width: 600, height: 112 }}>
            <BarChart data={rosterData} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }} barCategoryGap={12}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis type="category" dataKey="group" width={88} tickLine={false} axisLine={false} />
              <Bar dataKey="posted" stackId="a" fill="var(--color-posted)" isAnimationActive={false} />
              <Bar dataKey="waiting" stackId="a" fill="var(--color-waiting)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                <LabelList dataKey="waiting" position="right" className="fill-muted-foreground text-label-sm" formatter={(v: unknown) => `${v} not yet`} />
              </Bar>
            </BarChart>
          </ChartContainer>
        </div>
        {!loading && hasSync && coreWaiting.length ? (
          <div className="mt-4 border-t border-[color:var(--line-soft)] pt-3">
            <p className="text-label-sm text-muted-foreground">Core tier, not posted yet ({coreWaiting.length})</p>
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-body-sm">
              {coreWaiting.map((r) => (
                <a key={r.handle_key} href={`https://x.com/${r.handle}`} target="_blank" rel="noreferrer" className="text-[#3a4a4e] hover:underline">
                  @{r.handle}
                </a>
              ))}
            </p>
          </div>
        ) : null}
      </section>

      {xSync?.quote_mix?.length ? <QuoteMix mix={xSync.quote_mix} loading={loading} /> : null}

      <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5" aria-label="Payment details and posts">
        <h2 className="text-headline-sm">Payment details vs posts</h2>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,320px)_1fr] lg:items-center">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Stat label="Filled payment details" value={dash ?? filled.length} />
            <Stat label="Of those, posted on X" value={dash ?? filledOnX.length} sub={loading ? undefined : pct(filledOnX.length, filled.length)} />
            <Stat label="Submitted post link" value={dash ?? submitted.length} size="md" />
            <Stat label="Post verified on X" value={dash ?? verified.length} size="md" />
            {!loading && postNoPayment > 0 ? (
              <p className="col-span-2 text-body-sm text-[var(--warning)]">{postNoPayment} submitted a post without payment details yet.</p>
            ) : null}
          </dl>
          <ChartContainer config={funnelConfig} className="aspect-auto h-[200px] w-full" initialDimension={{ width: 600, height: 200 }}>
            <BarChart data={funnel} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 8 }} barCategoryGap={10}>
              <XAxis type="number" hide domain={[0, Math.max(1, filled.length)]} allowDecimals={false} />
              <YAxis type="category" dataKey="step" width={136} tickLine={false} axisLine={false} />
              <Bar dataKey="count" radius={4} isAnimationActive={false}>
                {funnel.map((d) => (
                  <Cell key={d.step} fill={d.fill} />
                ))}
                <LabelList dataKey="count" position="right" className="fill-foreground text-label-sm" />
              </Bar>
            </BarChart>
          </ChartContainer>
        </div>
      </section>
    </div>
  );
}
