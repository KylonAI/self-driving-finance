"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ExternalLink, RefreshCw } from "lucide-react";
import { RowsSkeleton } from "@/components/team-bits";
import { cn } from "@/lib/utils";
import { AdminOnlyError, useBoard, type BoardGroup, type BoardPerson } from "@/lib/creator/team-client";
import { buildUrlStateHref, readUrlState } from "@/lib/url-state";

const VIEWS = ["all", "chase", "ready", "inflight", "waiting", "paid"] as const;
type View = (typeof VIEWS)[number];
const GROUP_ORDER: BoardGroup[] = ["chase", "ready", "inflight", "waiting", "paid"];
const GROUP_LABEL: Record<BoardGroup, string> = {
  chase: "Posted, missing payout details",
  ready: "Posted and ready for payment request",
  inflight: "Payment request in progress",
  waiting: "Not posted yet",
  paid: "Paid in full",
};
const VIEW_LABEL: Record<View, string> = {
  all: "All direct",
  chase: "Chase details",
  ready: "Ready to file",
  inflight: "In progress",
  waiting: "Not posted",
  paid: "Paid",
};
const METHOD: Record<string, string> = { bank_transfer: "Bank transfer", paypal: "PayPal", stripe: "Stripe" };
const PAY_STATUS: Record<string, string> = {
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
const TICKET: Record<string, { label: string; tone: string }> = {
  paid: { label: "Paid", tone: "ok" },
  awaiting_approval: { label: "Awaiting approval", tone: "mid" },
  approved: { label: "Approved", tone: "mid" },
  in_transit: { label: "In transit", tone: "mid" },
  sent: { label: "Sent", tone: "mid" },
  requested: { label: "Requested", tone: "mid" },
  needs_info: { label: "Needs info", tone: "warn" },
};
const TONE: Record<string, string> = {
  ok: "bg-[var(--palette-kylon-bg)] text-[var(--palette-kylon-fg)]",
  mid: "bg-[var(--palette-cyan-bg)] text-[var(--palette-cyan-fg)]",
  warn: "bg-[var(--palette-orange-bg)] text-[var(--warning)]",
  no: "bg-[var(--muted)] text-muted-foreground",
};

function usd(n: number | null) {
  return n == null ? "-" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function clock(iso: string | null) {
  if (!iso) return "not synced";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "not synced" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

function Pill({ tone, children, href }: { tone: string; children: React.ReactNode; href?: string }) {
  const cls = cn("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-label-sm whitespace-nowrap", TONE[tone]);
  if (href?.startsWith("/")) return <Link href={href as never} className={cn(cls, "hover:underline")}>{children}</Link>;
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={cn(cls, "hover:underline")}>{children}</a>;
  return <span className={cls}>{children}</span>;
}

function XHandle({ handle }: { handle: string }) {
  return (
    <a href={`https://x.com/${handle}`} target="_blank" rel="noreferrer" className="text-label-md hover:underline">
      @{handle}
    </a>
  );
}

function PostCell({ p }: { p: BoardPerson }) {
  if (p.post.state === "none") return <Pill tone="no">Not posted</Pill>;
  return (
    <Pill tone="ok" href={p.post.url ?? undefined}>
      {p.post.state === "quote" ? "Quote live" : "Link submitted"} <ExternalLink className="size-3" />
    </Pill>
  );
}

function PaymentCell({ p }: { p: BoardPerson }) {
  if (!p.payment) return <Pill tone="no">Missing</Pill>;
  const pay = p.payment;
  return (
    <div className="flex flex-col items-start gap-1">
      <Pill tone={pay.missing.length ? "warn" : "ok"} href={`/team/payments/${pay.id}`}>
        {METHOD[pay.method ?? ""] ?? "Method TBD"}
        {pay.country ? <span className="opacity-70">{pay.country}</span> : null}
      </Pill>
      <span className="text-body-sm text-muted-foreground">
        {PAY_STATUS[pay.status] ?? pay.status}
        {pay.missing.length ? ` | missing ${pay.missing.join(", ")}` : ""}
      </span>
    </div>
  );
}

function TicketCell({ p }: { p: BoardPerson }) {
  if (!p.tickets.length) return <Pill tone="no">None</Pill>;
  return (
    <div className="flex flex-wrap gap-1">
      {p.tickets.map((t, i) => {
        const s = TICKET[t.status] ?? { label: t.status, tone: "warn" };
        return (
          <Pill key={`${t.ref_no}-${i}`} tone={s.tone}>
            #{t.ref_no ?? "?"} {s.label}
          </Pill>
        );
      })}
    </div>
  );
}

function nextStep(p: BoardPerson) {
  const open = p.tickets.find((t) => t.status !== "paid" && t.next_step);
  if (open?.next_step) return open.next_step;
  if (p.group === "chase") return "Posted; collect payout details";
  if (p.group === "ready") return "Ready to create payment request";
  if (p.group === "waiting") return p.payment ? "Details received; waiting for live post" : "Not posted yet";
  return "";
}

function DirectTable({ people, view }: { people: BoardPerson[]; view: View }) {
  const shown = view === "all" ? people : people.filter((p) => p.group === view);
  if (!shown.length) return <p className="py-12 text-center text-body-md text-muted-foreground">No creators in this view.</p>;
  const groups = GROUP_ORDER.map((g) => ({ g, rows: shown.filter((p) => p.group === g).sort((a, b) => (b.fee_usd ?? 0) - (a.fee_usd ?? 0)) })).filter((x) => x.rows.length);
  return (
    <div className="overflow-hidden rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      <div className="hidden grid-cols-[150px_80px_120px_190px_150px_1fr] gap-4 border-b border-[color:var(--line-soft)] px-4 py-2.5 text-label-sm text-muted-foreground lg:grid">
        <span>Handle</span>
        <span className="text-right">Fee</span>
        <span>X post</span>
        <span>Payout details</span>
        <span>Ticket</span>
        <span>Next step</span>
      </div>
      {groups.map(({ g, rows }) => (
        <section key={g} aria-label={GROUP_LABEL[g]}>
          <h3 className="border-b border-[color:var(--line-soft)] bg-[#fcf9f3] px-4 py-2 text-label-sm text-[#3a4a4e]">
            {GROUP_LABEL[g]} | {rows.length}
          </h3>
          <ul className="divide-y divide-[color:var(--line-soft)]">
            {rows.map((p) => (
              <li key={p.handle_key} className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[150px_80px_120px_190px_150px_1fr] lg:items-start">
                <div className="min-w-0 truncate">
                  <XHandle handle={p.handle} />
                </div>
                <div className="text-right text-body-md tabular-nums">{usd(p.fee_usd)}</div>
                <div><PostCell p={p} /></div>
                <div><PaymentCell p={p} /></div>
                <div><TicketCell p={p} /></div>
                <p className="col-span-2 line-clamp-3 text-body-sm text-muted-foreground lg:col-span-1" title={nextStep(p)}>{nextStep(p)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AgencyTable({ people }: { people: BoardPerson[] }) {
  const rows = [...people].sort((a, b) => a.source.localeCompare(b.source) || Number(a.post.state !== "none") - Number(b.post.state !== "none"));
  return (
    <div className="overflow-hidden rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      <ul className="divide-y divide-[color:var(--line-soft)]">
        {rows.map((p) => (
          <li key={p.handle_key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[180px_160px_90px_1fr]">
            <div className="min-w-0 truncate"><XHandle handle={p.handle} /></div>
            <span className="text-body-sm text-muted-foreground sm:order-none">{p.source}</span>
            <span className="text-body-md tabular-nums sm:text-right">{usd(p.fee_usd)}</span>
            <div><PostCell p={p} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PartnerBlock({ people }: { people: BoardPerson[] }) {
  const waiting = people.filter((p) => p.post.state === "none").sort((a, b) => a.handle_key.localeCompare(b.handle_key));
  const posted = people.filter((p) => p.post.state !== "none").sort((a, b) => a.handle_key.localeCompare(b.handle_key));
  return (
    <div className="grid gap-4 rounded-[10px] border border-[color:var(--line-soft)] bg-white p-4">
      <div>
        <p className="text-label-sm text-muted-foreground">Not posted yet | {waiting.length}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-body-sm">
          {waiting.length ? waiting.map((p) => <XHandle key={p.handle_key} handle={p.handle} />) : <span className="text-muted-foreground">All posted</span>}
        </p>
      </div>
      <div>
        <p className="text-label-sm text-muted-foreground">Posted | {posted.length}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-body-sm">
          {posted.map((p) => (
            <a key={p.handle_key} href={p.post.url ?? `https://x.com/${p.handle}`} target="_blank" rel="noreferrer" className="text-[#3a4a4e] hover:underline">@{p.handle}</a>
          ))}
        </p>
      </div>
    </div>
  );
}

function Step({ label, value, of }: { label: string; value: number | string; of?: number }) {
  return (
    <div className="min-w-[96px]">
      <p className="text-label-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-headline-md tabular-nums">
        {value}
        {of != null ? <span className="text-body-md text-muted-foreground"> / {of}</span> : null}
      </p>
    </div>
  );
}

function AdminOnly() {
  return (
    <div className="mx-auto max-w-md px-5 pt-24 text-center">
      <h1 className="text-headline-lg">Payment admins only</h1>
      <p className="mt-3 text-body-md text-muted-foreground">This board shows agreed fees and payout progress, and is restricted to payment admins.</p>
      <Link href="/team" className="mt-6 inline-block text-body-md underline underline-offset-4">Back to team view</Link>
    </div>
  );
}

function BoardPage() {
  const params = useSearchParams();
  const pathname = usePathname();
  const view = readUrlState<View>(new URLSearchParams(params.toString()), "view", VIEWS, "all");
  const { data, isLoading, isFetching, error } = useBoard();
  if (error instanceof AdminOnlyError) return <AdminOnly />;

  const people = data?.people ?? [];
  const direct = people.filter((p) => p.direct);
  const agency = people.filter((p) => p.tier === "core" && !p.direct);
  const partner = people.filter((p) => p.tier === "partner");
  const s = data?.summary;
  const counts = Object.fromEntries(VIEWS.map((v) => [v, v === "all" ? direct.length : direct.filter((p) => p.group === v).length])) as Record<View, number>;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10 pb-24">
      <Link href="/team" className="inline-flex items-center gap-1.5 text-body-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Team view
      </Link>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-headline-lg">Campaign creator payouts: posts and payments</h1>
          <p className="mt-1 max-w-2xl text-body-md text-muted-foreground">
            Payout details and post links load live; X quote sync and Vendor Payments tickets refresh on schedule. Bank account numbers are never shown on this board.
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
          <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} />
          X {clock(data?.x_synced_at ?? null)} | Tickets {clock(data?.vp_synced_at ?? null)}
        </p>
      </div>

      <section className="mt-6 flex flex-wrap gap-x-10 gap-y-4 border-y border-[color:var(--line-soft)] py-5" aria-label="Direct creator progress">
        <Step label="Direct creators" value={isLoading ? "-" : (s?.direct ?? 0)} />
        <Step label="Posted on X" value={isLoading ? "-" : (s?.direct_posted ?? 0)} of={s?.direct} />
        <Step label="Details submitted" value={isLoading ? "-" : (s?.direct_payment ?? 0)} of={s?.direct} />
        <Step label="Ticket filed" value={isLoading ? "-" : (s?.direct_ticket ?? 0)} of={s?.direct} />
        <Step label="Paid in full" value={isLoading ? "-" : (s?.direct_paid ?? 0)} of={s?.direct} />
        <Step label="Agreed total" value={isLoading ? "-" : usd(s?.direct_fee_usd ?? 0)} />
      </section>

      <h2 className="mt-8 text-headline-sm">Direct</h2>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Filter by progress">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={buildUrlStateHref({ pathname, search: params.toString() }, { view: v === "all" ? null : v }) as never}
            replace
            scroll={false}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-label-sm",
              view === v ? "border-[#0d0c0b] bg-[#0d0c0b] text-white" : "border-[#3a251929] bg-white text-[#3a4a4e] hover:bg-[#fcf9f3]",
            )}
          >
            {VIEW_LABEL[v]}
            <span className={cn("tabular-nums", view === v ? "text-white/70" : "text-muted-foreground")}>{isLoading ? "-" : counts[v]}</span>
          </Link>
        ))}
      </nav>
      <div className="mt-4">
        {isLoading ? <RowsSkeleton /> : error ? <p className="text-body-md text-destructive">Failed to load board.</p> : <DirectTable people={direct} view={view} />}
      </div>

      <h2 id="agency" className="mt-10 text-headline-sm">
        Agency | {isLoading ? "-" : `${s?.agency_posted ?? 0} / ${s?.agency ?? 0} posted`}
      </h2>
      <p className="mt-1 text-body-sm text-muted-foreground">Agency-managed accounts are paid through agency invoices; creators do not submit individual bank forms.</p>
      <div className="mt-3">{isLoading ? <RowsSkeleton /> : <AgencyTable people={agency} />}</div>

      <h2 id="partner" className="mt-10 text-headline-sm">
        Partner tier | {isLoading ? "-" : `${s?.partner_posted ?? 0} / ${s?.partner ?? 0} posted`}
      </h2>
      <p className="mt-1 text-body-sm text-muted-foreground">Partner tier is settled in bulk; this section tracks remaining posts.</p>
      <div className="mt-3">{isLoading ? <RowsSkeleton /> : <PartnerBlock people={partner} />}</div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <BoardPage />
    </Suspense>
  );
}
