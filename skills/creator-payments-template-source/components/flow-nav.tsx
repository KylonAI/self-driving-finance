"use client";

import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { strings, withLang, type Lang } from "@/lib/creator/i18n";

export function FlowNav({ current, handle, lang = "en" }: { current: "payment" | "post"; handle?: string; lang?: Lang }) {
  const q = handle ? `?handle=${encodeURIComponent(handle)}` : "";
  const t = strings(lang);
  const items = [
    { key: "payment", label: t.navPayment, href: withLang(`/payment${q}`, lang) },
    { key: "post", label: t.navPost, href: withLang(`/post${q}`, lang) },
  ] as const;
  return (
    <nav aria-label="Forms" className="inline-flex rounded-full border border-[#e5e7eb] bg-white p-1 shadow-xs">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href as Route}
          aria-current={current === item.key ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors",
            current === item.key ? "bg-[#111827] text-white" : "text-[#4b5563] hover:text-[#111827]",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function FormCard({ title, subtitle, action, children }: { title: string; subtitle: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-[20px] border border-[#e5e7eb] bg-white p-6 shadow-xs sm:p-9">
      <div className="flex items-start justify-between gap-4">
        <h1 className="font-display text-[30px] leading-[1.15] text-[#111827]">{title}</h1>
        {action}
      </div>
      <p className="mt-2 text-[15px] leading-6 text-[#4b5563]">{subtitle}</p>
      <div className="mt-7">{children}</div>
    </div>
  );
}
