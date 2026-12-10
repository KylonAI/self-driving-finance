"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Send, Wallet } from "lucide-react";

const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME;

function withHandle(path: "/payment" | "/post", handle: string | null): Route {
  return (handle ? `${path}?handle=${encodeURIComponent(handle)}` : path) as Route;
}

function Home() {
  const params = useSearchParams();
  const handle = params.get("handle");

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 sm:px-5">
      <section className="grid gap-6 px-1 pt-12 pb-10 md:grid-cols-[1.3fr_1fr] md:items-end md:pt-16">
        <h1 className="font-display text-[40px] leading-[1.06] text-[#111827] md:text-[56px]">Creator payments.</h1>
        <div className="md:text-right">
          <p className="text-[17px] font-medium text-[#111827]">
            {BRAND_NAME ? `Thanks for working with ${BRAND_NAME}.` : "Thanks for working with us."}
          </p>
          <p className="mt-1 text-[16px] leading-6 text-[#4b5563]">Send your payment details, then your post link.</p>
        </div>
      </section>

      <section aria-label="Choose a form" className="grid gap-5 md:grid-cols-2">
        <OptionCard
          href={withHandle("/payment", handle)}
          eyebrow="Step 1 · Payment"
          icon={<Wallet className="size-5" />}
          title="Payment details"
          body="Bank transfer, Stripe, or PayPal invoice details. Takes about two minutes."
          cta="Add payment details"
        />
        <OptionCard
          href={withHandle("/post", handle)}
          eyebrow="Step 2 · Post"
          icon={<Send className="size-5" />}
          title="Submit your post"
          body="Send us the link once your post is live."
          cta="Submit post link"
        />
      </section>
    </main>
  );
}

function OptionCard({ href, eyebrow, icon, title, body, cta }: { href: Route; eyebrow: string; icon: React.ReactNode; title: string; body: string; cta: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-[250px] flex-col rounded-[20px] border border-[#e5e7eb] bg-white p-7 shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#d1d5db] hover:shadow-sm sm:p-8"
    >
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#6b7280]">{eyebrow}</p>
        <span className="flex size-10 items-center justify-center rounded-full bg-[#f3f4f6] text-[#111827]">{icon}</span>
      </div>
      <h2 className="font-display mt-auto pt-10 text-[30px] leading-[1.08] text-[#111827]">{title}</h2>
      <p className="mt-2 text-[15px] leading-6 text-[#4b5563]">{body}</p>
      <span className="mt-6 inline-flex h-11 w-fit items-center justify-center rounded-[10px] bg-[#111827] px-5 text-[14px] font-medium text-white transition-colors group-hover:bg-[#374151]">
        {cta}
      </span>
    </Link>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
