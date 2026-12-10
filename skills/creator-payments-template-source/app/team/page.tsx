"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CircleHelp, ExternalLink, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ThreadChips, useCreatorThreads } from "@/components/creator-threads";
import { RowsSkeleton, StatusPill, TeamOnly, formatDate, money } from "@/components/team-bits";
import { POST_STATUS_OPTIONS, countryName } from "@/lib/creator/constants";
import { paymentScopeText } from "@/lib/creator/validation";
import { TeamOnlyError, useBoard, usePayments, usePosts, useTeamAccess, useUpdateRecord } from "@/lib/creator/team-client";
import { buildUrlStateHref, readUrlState } from "@/lib/url-state";

type Tab = "payments" | "posts";

// Search by X handle or record ID. Also matches name, email and post link.
function normalize(v: unknown) {
  return String(v ?? "").trim().toLowerCase().replace(/^@/, "");
}
function matches(q: string, values: unknown[]) {
  const needle = normalize(q);
  if (!needle) return true;
  return values.some((v) => normalize(v).includes(needle));
}

// Six-step payment flow. The record status holds our manual steps; a Vendor Payments
// request moves the row to Payment requested, and paid requests to Paid, without waiting for a manual edit.
type Ticket = { ref_no: number | null; status: string };
const FLOW = ["Submitted", "Checking", "Verified", "Payment requested", "Paid", "Confirmed"] as const;
const STEP_OF: Record<string, number> = {
  new: 0, checking: 1, needs_fix: 1, verified: 2, approved: 2, payment_requested: 3, deposit_paid: 3, paid_in_full: 4, confirmed: 5,
};
const VP_LABEL: Record<string, string> = {
  requested: "Ready for approval",
  needs_info: "Needs info",
  awaiting_approval: "Awaiting approval",
  in_transit: "Sent",
  paid: "Paid",
  failed: "Failed",
};
function vpRef(t: Ticket) {
  return t.ref_no == null ? "VP" : `VP-${String(t.ref_no).padStart(3, "0")}`;
}
function effectiveStatus(status: string, tickets: Ticket[]) {
  if (status === "confirmed" || status === "needs_fix" || status === "superseded") return status;
  if (tickets.length && tickets.every((t) => t.status === "paid")) return "paid_in_full";
  if (tickets.length && (STEP_OF[status] ?? 0) < 3) return "payment_requested";
  return status;
}
function FlowBar({ status }: { status: string }) {
  const step = STEP_OF[status] ?? 0;
  const blocked = status === "needs_fix";
  return (
    <div className="flex gap-0.5" aria-hidden>
      {FLOW.map((s, i) => (
        <span
          key={s}
          className={
            "h-1 w-3.5 rounded-full " +
            (i < step || (i === step && !blocked) ? "bg-[var(--palette-kylon-fg)]" : i === step ? "bg-[var(--destructive)]" : "bg-[var(--line-soft)]")
          }
        />
      ))}
    </div>
  );
}
function PaymentStage({ status, tickets = [] }: { status: string; tickets?: Ticket[] }) {
  const shown = effectiveStatus(status, tickets);
  const open = tickets.filter((t) => t.status !== "paid");
  const detail = (shown === "payment_requested" ? open : tickets).map((t) => `${vpRef(t)} ${VP_LABEL[t.status] ?? t.status.replace(/_/g, " ")}`).join(", ");
  return (
    <div className="flex flex-col items-end gap-1.5">
      <StatusPill kind="payment" value={shown} />
      <FlowBar status={shown} />
      {detail ? <span className="text-body-sm text-muted-foreground">{detail}</span> : null}
    </div>
  );
}

const FLOW_HELP: { title: string; body: string }[] = [
  { title: "Submitted", body: "The creator sends payment details on the portal. A record appears here and a thread opens in #launch-x-payment." },
  { title: "Checking", body: "In the thread we check two things: the amount they wrote matches the amount we agreed, and the post link is their real, live post. Anything off is marked Needs fix." },
  { title: "Verified, then Approved", body: "When both checks pass the record is Verified. The campaign leads then approve it." },
  { title: "Payment requested", body: "After approval the operations agent files the request in Vendor Payments. The small text shows that request and where it is (Needs info, Ready for approval, Awaiting approval)." },
  { title: "Paid", body: "Designated approvers confirm and the payment is sent." },
  { title: "Confirmed", body: "The creator confirms they received it." },
];
function FlowHelp() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d1d5db] bg-white px-3 text-[13px] font-medium text-[#111827] hover:bg-[#f8f9fa]">
          <CircleHelp className="size-4 text-[#374151]" />
          How status works
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[340px]">
        <p className="text-label-md">How payment status works</p>
        <ol className="mt-3 grid gap-2.5">
          {FLOW_HELP.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[18px_1fr] gap-2">
              <span className="text-label-sm text-muted-foreground">{i + 1}</span>
              <div>
                <p className="text-label-sm">{s.title}</p>
                <p className="text-body-sm text-muted-foreground">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}

function PaymentsList({ q }: { q: string }) {
  const { data, isLoading, error } = usePayments();
  const board = useBoard();
  const router = useRouter();
  const threadsBy = useCreatorThreads();
  const ticketsBy = new Map<string, Ticket[]>((board.data?.people ?? []).map((p) => [p.handle_key, p.tickets]));
  if (error instanceof TeamOnlyError) return <TeamOnly financeOnly={error.adminOnly} />;
  if (isLoading) return <RowsSkeleton />;
  if (error) return <p className="text-body-md text-destructive">Could not load payment details.</p>;
  const all = (data ?? []).filter((r) => r.data.status !== "superseded");
  const rows = all.filter((r) => matches(q, [r.data.x_handle, r.record_id, r.data.full_name, r.data.email, r.data.business_name]));
  if (all.length && !rows.length) return <p className="py-16 text-center text-body-md text-muted-foreground">No payment details match “{q}”.</p>;
  if (!rows.length) return <p className="py-16 text-center text-body-md text-muted-foreground">No payment details yet. Share the portal link with a creator to get the first one.</p>;
  return (
    <ul className="divide-y divide-[color:var(--line-soft)] rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      {rows.map((r) => (
        <li key={r.record_id}>
          <div
            role="link"
            tabIndex={0}
            onClick={() => router.push(`/team/payments/${r.record_id}`)}
            onKeyDown={(e) => { if (e.key === "Enter") router.push(`/team/payments/${r.record_id}`); }}
            className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-3 px-4 py-3.5 hover:bg-[var(--hover-overlay)] sm:grid-cols-[1.3fr_1fr_110px_110px_200px]"
          >
            <div className="min-w-0">
              <Link href={`/team/payments/${r.record_id}`} onClick={(e) => e.stopPropagation()} className="block truncate text-label-md hover:underline">@{r.data.x_handle}</Link>
              <p className="truncate text-body-sm text-muted-foreground">{r.data.full_name}</p>
              <ThreadChips threads={threadsBy.data?.get(normalize(r.data.x_handle))} />
            </div>
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              {r.data.payment_method === "stripe" ? (
                <span className="rounded-full bg-[#EEEDFF] px-2.5 py-0.5 text-[12px] font-medium text-[#4B44C9]">Stripe link</span>
              ) : r.data.payment_method === "paypal" ? (
                <span className="rounded-full bg-[#E3EEFB] px-2.5 py-0.5 text-[12px] font-medium text-[#1F5FA8]">PayPal invoice</span>
              ) : (
                <>
                  <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[12px] font-medium text-[#374151]">Bank</span>
                  <span className="truncate text-body-sm text-muted-foreground">{countryName(String(r.data.bank_country ?? ""))}</span>
                </>
              )}
            </div>
            <div className="hidden sm:block"><p className="text-body-md">{money(r.data.agreed_fee_usd)}</p>{r.data.payment_scope ? <p className="truncate text-body-sm text-muted-foreground">{paymentScopeText(r.data.payment_scope, r.data.payment_scope_other)}</p> : null}</div>
            <p className="hidden text-body-sm text-muted-foreground sm:block">{formatDate(r.created_at)}</p>
            <div className="justify-self-end text-right"><PaymentStage status={String(r.data.status)} tickets={ticketsBy.get(normalize(r.data.x_handle))} /></div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PostsList({ q }: { q: string }) {
  const { data, isLoading, error } = usePosts();
  const update = useUpdateRecord("post_submissions");
  if (error instanceof TeamOnlyError) return <TeamOnly />;
  if (isLoading) return <RowsSkeleton />;
  if (error) return <p className="text-body-md text-destructive">Could not load posts.</p>;
  const all = data ?? [];
  const rows = all.filter((r) => matches(q, [r.data.x_handle, r.record_id, r.data.payment_detail_id, r.data.post_url, r.data.extra_urls]));
  if (all.length && !rows.length) return <p className="py-16 text-center text-body-md text-muted-foreground">No posts match “{q}”.</p>;
  if (!rows.length) return <p className="py-16 text-center text-body-md text-muted-foreground">No posts submitted yet.</p>;
  return (
    <ul className="divide-y divide-[color:var(--line-soft)] rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      {rows.map((r) => (
        <li key={r.record_id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[1fr_1.4fr_120px_170px]">
          <div className="min-w-0">
            <p className="truncate text-label-md">@{r.data.x_handle}</p>
            <p className="truncate text-body-sm text-muted-foreground">
              {r.data.payment_detail_id ? (
                <Link className="underline-offset-4 hover:underline" href={`/team/payments/${r.data.payment_detail_id}`}>Payment details</Link>
              ) : "No payment details yet"}
            </p>
          </div>
          <a href={String(r.data.post_url)} target="_blank" rel="noreferrer" className="hidden min-w-0 items-center gap-1.5 truncate text-body-sm text-[#374151] hover:underline sm:flex">
            <ExternalLink className="size-3.5 shrink-0" />
            <span className="truncate">{String(r.data.post_url).replace(/^https?:\/\//, "")}</span>
          </a>
          <p className="hidden text-body-sm text-muted-foreground sm:block">{formatDate(r.created_at)}</p>
          <Select
            value={String(r.data.status)}
            onValueChange={(v) => update.mutate({ id: r.record_id, patch: { status: v } })}
          >
            <SelectTrigger className="h-9 w-[160px] justify-self-end bg-white" aria-label={`Status for @${r.data.x_handle}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {POST_STATUS_OPTIONS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </li>
      ))}
    </ul>
  );
}

function TeamPage() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const tab = readUrlState<Tab>(new URLSearchParams(params.toString()), "tab", ["payments", "posts"], "payments");
  const access = useTeamAccess();
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  useEffect(() => setQ(urlQ), [urlQ]);
  const onSearch = (value: string) => {
    setQ(value);
    router.replace(buildUrlStateHref({ pathname, search: params.toString(), hash: typeof window === "undefined" ? "" : window.location.hash }, { q: value.trim() ? value : null }) as never);
  };

  return (
    <main className="mx-auto max-w-5xl px-5 pt-10 pb-24">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-headline-lg">Creator submissions</h1>
            <FlowHelp />
          </div>
          <p className="mt-1 text-body-md text-muted-foreground">Payment details and published posts from the creator portal.</p>
          {access.data?.admin ? (
            <p className="mt-2 flex gap-4 text-body-sm">
              <Link href="/team/board" className="text-[#374151] underline underline-offset-4">Launch payment board</Link>
              <Link href="/team/match" className="text-[#374151] underline underline-offset-4">Payment vs post check</Link>
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => router.replace(buildUrlStateHref({ pathname, search: params.toString(), hash: typeof window === "undefined" ? "" : window.location.hash }, { tab: v }) as never)}>
          <TabsList>
            <TabsTrigger value="payments">Payment details</TabsTrigger>
            <TabsTrigger value="posts">Posts</TabsTrigger>
          </TabsList>
        </Tabs>
        </div>
      </div>
      <div className="relative mt-6 sm:max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search by X handle or ID"
          aria-label="Search by X handle or ID"
          className="h-10 bg-white pl-9"
        />
      </div>
      <div className="mt-4">{tab === "posts" ? <PostsList q={q} /> : <PaymentsList q={q} />}</div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <TeamPage />
    </Suspense>
  );
}
