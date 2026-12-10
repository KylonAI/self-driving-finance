"use client";

import { cn } from "@/lib/utils";
import { PAYMENT_STATUS_OPTIONS, POST_STATUS_OPTIONS } from "@/lib/creator/constants";
import { Skeleton } from "@/components/ui/skeleton";

const TONE: Record<string, string> = {
  blue: "bg-[var(--palette-cyan-bg)] text-[var(--palette-cyan-fg)]",
  purple: "bg-[var(--palette-purple-bg)] text-[var(--palette-purple-fg)]",
  amber: "bg-[var(--palette-orange-bg)] text-[var(--warning)]",
  green: "bg-[var(--palette-kylon-bg)] text-[var(--palette-kylon-fg)]",
  rose: "bg-[var(--destructive-subtle)] text-[var(--destructive)]",
  gray: "bg-[var(--muted)] text-muted-foreground",
};

export function StatusPill({ kind, value }: { kind: "payment" | "post"; value: string | null | undefined }) {
  const options: readonly { id: string; label: string; color: string }[] = kind === "payment" ? PAYMENT_STATUS_OPTIONS : POST_STATUS_OPTIONS;
  const opt = options.find((o) => o.id === value);
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-label-sm whitespace-nowrap", TONE[opt?.color ?? "gray"])}>
      {opt?.label ?? value ?? "Unknown"}
    </span>
  );
}

/** Plain pill with a fixed tone, for derived states that are not a record field (e.g. the Vendor Payments stage). */
export function TonePill({ label, color }: { label: string; color: keyof typeof TONE | string }) {
  return (
    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-label-sm whitespace-nowrap", TONE[color] ?? TONE.gray)}>
      {label}
    </span>
  );
}

export function TeamOnly({ financeOnly = false }: { financeOnly?: boolean }) {
  return (
    <div className="mx-auto max-w-md px-5 pt-24 text-center">
      <h1 className="text-headline-lg">{financeOnly ? "Finance only" : "Team only"}</h1>
      <p className="mt-3 text-body-md text-muted-foreground">
        {financeOnly
          ? "Payout details are visible to the payment admins your team configured. Ask a finance owner if you need access."
          : "Submissions are visible to workspace team members. Open this App from your workspace to see them."}
      </p>
    </div>
  );
}

export function RowsSkeleton() {
  return (
    <div className="grid gap-2">
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
    </div>
  );
}

export function formatDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function money(value: string | number | null | undefined) {
  if (value == null || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }) : String(value);
}
