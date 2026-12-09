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
    <nav aria-label="Forms" className="inline-flex rounded-full border border-[#3a251929] bg-[#fcf9f3] p-1">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href as Route}
          aria-current={current === item.key ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors",
            current === item.key ? "bg-[#0d0c0b] text-white" : "text-[#4c5f63] hover:text-[#0d0c0b]",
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
    <div className="rounded-[22px] border border-[#3a251929] bg-[#fcf9f3] p-6 shadow-[0_18px_40px_-24px_rgba(58,37,25,0.35)] sm:p-9">
      <div className="flex items-start justify-between gap-4">
        <h1 className="font-display text-[34px] leading-[1.15]">{title}</h1>
        {action}
      </div>
      <p className="mt-2 text-[15px] leading-6 text-[#4c5f63]">{subtitle}</p>
      <div className="mt-7">{children}</div>
    </div>
  );
}
