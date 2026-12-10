"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentLog } from "@/components/payment-log";
import { useCreatorThreads } from "@/components/creator-threads";
import { StatusPill, TeamOnly, formatDate, money } from "@/components/team-bits";
import { PAYMENT_STATUS_OPTIONS, TAX_STATUS_OPTIONS, countryName } from "@/lib/creator/constants";
import { paymentScopeText } from "@/lib/creator/validation";
import { TeamOnlyError, usePayment, usePosts, useUpdateRecord, type TeamRecord } from "@/lib/creator/team-client";

const LOCAL_LABEL: Record<string, string> = {
  aba_routing: "ABA routing", ifsc: "IFSC", sort_code: "Sort code", bsb: "BSB",
  transit_institution: "Transit + institution", routing_number: "Routing number", bank_code: "Bank / branch code",
};

function payoutLines(d: TeamRecord["data"]): [string, string][] {
  const fee = Number(d.agreed_fee_usd ?? 0);
  const lines: [string, string][] = [
    ["Creator", `@${d.x_handle}`],
    ["Agreed fee", d.deposit_paid_on ? `${money(fee)} (50% deposit paid ${d.deposit_paid_on})` : money(fee)],
    ...(d.payment_scope ? ([["Covers", paymentScopeText(d.payment_scope, d.payment_scope_other)]] as [string, string][]) : []),
    ["Payee", `${d.full_name}${d.payee_type === "business" && d.business_name ? ` / ${d.business_name}` : ""}`],
    ["Address", [d.address_line1, d.address_line2, d.city, d.region, d.postal_code, countryName(String(d.country ?? ""))].filter(Boolean).join(", ")],
    ["Contact email", String(d.email ?? "")],
  ];
  if (d.phone) lines.push(["Phone", String(d.phone)]);
  if (d.payment_method === "stripe") {
    lines.push(["Method", "Stripe link (pay by card)"]);
    lines.push(["Stripe link", String(d.stripe_link_deposit ?? "")]);
    if (d.stripe_link_final) lines.push(["Stripe link (final 50%)", String(d.stripe_link_final)]);
    lines.push(["Stripe email", String(d.stripe_email ?? "")]);
  } else if (d.payment_method === "paypal") {
    lines.push(["Method", "PayPal invoice (pay by card, no PayPal account needed)"]);
    lines.push(["PayPal invoice link", String(d.paypal_invoice_url ?? "")]);
  } else {
    lines.push(["Method", "International bank transfer"]);
    lines.push(["Account holder", String(d.bank_account_holder ?? "")]);
    lines.push(["Bank", String(d.bank_name ?? "")]);
    if (d.bank_address) lines.push(["Bank address", String(d.bank_address)]);
    lines.push(["Bank country", countryName(String(d.bank_country ?? ""))]);
    lines.push(["Currency", d.account_currency === "NON_USD" ? `Not USD${d.fx_consent ? " (agreed to local-currency payout, fees on creator)" : ""}` : String(d.account_currency ?? "")]);
    if (d.holder_relation && d.holder_relation !== "self") {
      lines.push(["Account belongs to", `${d.holder_relation === "company" ? "Creator's company" : "Someone else"}: ${d.business_name ?? ""}${d.holder_country ? `, ${countryName(String(d.holder_country))}` : ""}`]);
      lines.push(["Payout authorized", d.holder_authorized ? "Yes" : "No"]);
    }
    lines.push(["Account / IBAN", String(d.account_number ?? "")]);
    if (d.swift_bic) lines.push(["SWIFT / BIC", String(d.swift_bic)]);
    if (d.local_code) lines.push([LOCAL_LABEL[String(d.local_code_type)] ?? "Local code", String(d.local_code)]);
    if (d.account_type) lines.push(["Account type", String(d.account_type)]);
  }
  const tax = TAX_STATUS_OPTIONS.find((o) => o.id === d.tax_status);
  if (tax) lines.push(["Tax status", tax.label]);
  if (d.notes) lines.push(["Creator notes", String(d.notes)]);
  return lines;
}

export default function Page() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const { data, isLoading, error } = usePayment(paymentId);
  const posts = usePosts();
  const update = useUpdateRecord("payment_details");
  const threads = useCreatorThreads();

  if (error instanceof TeamOnlyError) return <TeamOnly financeOnly={error.adminOnly} />;
  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl px-5 pt-10"><Skeleton className="h-8 w-48" /><Skeleton className="mt-6 h-96 w-full rounded-[10px]" /></main>
    );
  }
  if (error || !data) {
    return (
      <main className="mx-auto max-w-5xl px-5 pt-16">
        <p className="text-body-md text-muted-foreground">This submission doesn&apos;t exist.</p>
        <Link href="/team" className="mt-3 inline-block text-label-md text-[#374151]">Back to submissions</Link>
      </main>
    );
  }

  const d = data.data;
  const lines = payoutLines(d);
  const linkedPosts = (posts.data ?? []).filter((p) => p.data.payment_detail_id === data.record_id || p.data.x_handle?.toString().toLowerCase() === String(d.x_handle).toLowerCase());
  const save = (patch: Record<string, string | number | null>) =>
    update.mutate({ id: data.record_id, patch }, { onSuccess: () => toast.success("Saved"), onError: (e) => toast.error(e.message) });

  return (
    <main className="mx-auto max-w-5xl px-5 pt-10 pb-24">
      <Link href="/team" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--line-soft)] bg-white px-3 text-[13px] font-medium text-[#374151] hover:bg-[#f8f9fa]"><ArrowLeft className="size-4" />Back</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-headline-lg">@{d.x_handle}</h1>
        <StatusPill kind="payment" value={String(d.status)} />
        <span className="text-body-sm text-muted-foreground">Submitted {formatDate(data.created_at)}</span>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-8">
        <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white">
          <div className="flex items-center justify-between border-b border-[color:var(--line-soft)] px-5 py-3">
            <h2 className="text-label-md">Payout details</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(lines.map(([k, v]) => `${k}: ${v}`).join("\n"));
                toast.success("Copied for the payment request");
              }}
            >
              <Copy className="size-3.5" /> Copy all
            </Button>
          </div>
          <dl className="divide-y divide-[color:var(--line-soft)]">
            {lines.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[160px_1fr] gap-3 px-5 py-2.5">
                <dt className="text-body-sm text-muted-foreground">{k}</dt>
                <dd className="font-mono text-[13px] break-all">{v.startsWith("https://") ? <a className="text-[#374151] underline underline-offset-4" href={v} target="_blank" rel="noreferrer">{v}</a> : v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <PaymentLog handle={String(d.x_handle)} legacyNote={String(d.internal_notes ?? "").trim() || undefined} />
        </div>

        <aside className="grid content-start gap-6">
          <section className="grid gap-4 rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5">
            <h2 className="text-label-md">Payment progress</h2>
            <label className="grid gap-1.5 text-body-sm">
              Status
              <Select value={String(d.status)} onValueChange={(v) => save({ status: v })}>
                <SelectTrigger className="h-10 w-full bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_STATUS_OPTIONS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-body-sm">
                50% paid on
                <Input type="date" defaultValue={String(d.deposit_paid_on ?? "")} onBlur={(e) => e.target.value !== String(d.deposit_paid_on ?? "") && save({ deposit_paid_on: e.target.value || null })} />
              </label>
              <label className="grid gap-1.5 text-body-sm">
                Final paid on
                <Input type="date" defaultValue={String(d.final_paid_on ?? "")} onBlur={(e) => e.target.value !== String(d.final_paid_on ?? "") && save({ final_paid_on: e.target.value || null })} />
              </label>
            </div>
          </section>

          <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5">
            <h2 className="text-label-md">Threads</h2>
            {threads.data?.get(String(d.x_handle).toLowerCase().replace(/^@/, ""))?.length ? (
              <ul className="mt-3 grid gap-2">
                {threads.data.get(String(d.x_handle).toLowerCase().replace(/^@/, ""))!.map((t) => (
                  <li key={t.url} className="grid gap-0.5">
                    <a href={t.url} target="_blank" rel="noreferrer" className="text-body-sm font-medium text-[#374151] hover:underline">{t.label}</a>
                    {t.title ? <span className="truncate text-[12px] text-muted-foreground">{t.title}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-body-sm text-muted-foreground">No linked threads yet.</p>
            )}
          </section>

          <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white p-5">
            <h2 className="text-label-md">Posts from @{d.x_handle}</h2>
            {linkedPosts.length ? (
              <ul className="mt-3 grid gap-2">
                {linkedPosts.map((p) => (
                  <li key={p.record_id} className="flex items-center justify-between gap-3">
                    <a href={String(p.data.post_url)} target="_blank" rel="noreferrer" className="truncate text-body-sm text-[#374151] hover:underline">
                      {String(p.data.post_url).replace(/^https?:\/\//, "")}
                    </a>
                    <StatusPill kind="post" value={String(p.data.status)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-body-sm text-muted-foreground">No post submitted yet.</p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
