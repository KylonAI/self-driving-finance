"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Send, Wallet } from "lucide-react";
import { Eyebrow, HeroArt } from "@/components/hero-art";

function withHandle(path: "/payment" | "/post", handle: string | null): Route {
  return (handle ? `${path}?handle=${encodeURIComponent(handle)}` : path) as Route;
}

function Home() {
  const params = useSearchParams();
  const handle = params.get("handle");

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-5">
      <HeroArt className="h-[240px] sm:h-[380px]" />

      <section className="grid gap-6 px-1 pt-10 pb-10 md:grid-cols-[1.3fr_1fr] md:items-end md:pt-14">
        <h1 className="font-display text-[44px] leading-[1.02] md:text-[68px]">Creator payments.</h1>
        <div className="md:text-right">
          <p className="text-[17px] font-medium text-[#3a4a4e]">Thanks for working with Kylon.</p>
          <p className="mt-1 text-[16px] leading-6 text-[#4c5f63]">Send your payment details, then your post link.</p>
        </div>
      </section>

      <section aria-label="Choose a form" className="grid gap-4 md:grid-cols-2">
        <OptionCard
          href={withHandle("/payment", handle)}
          eyebrow="Step 1 · Payment"
          tone="bg-[#dfe5e3]"
          icon={<Wallet className="size-5" />}
          title="Payment details"
          body="Bank transfer details. Takes about two minutes."
          cta="Add payment details"
        />
        <OptionCard
          href={withHandle("/post", handle)}
          eyebrow="Step 2 · Post"
          tone="bg-[#ecd29a]"
          icon={<Send className="size-5" />}
          title="Submit your post"
          body="Send us the link once your post is live."
          cta="Submit post link"
        />
      </section>
    </main>
  );
}

function OptionCard({ href, eyebrow, tone, icon, title, body, cta }: { href: Route; eyebrow: string; tone: string; icon: React.ReactNode; title: string; body: string; cta: string }) {
  return (
    <Link
      href={href}
      className={`group flex min-h-[260px] flex-col rounded-[22px] border border-[#3a251914] p-7 transition-transform hover:-translate-y-0.5 sm:p-8 ${tone}`}
    >
      <div className="flex items-center justify-between">
        <Eyebrow>{eyebrow}</Eyebrow>
        <span className="flex size-10 items-center justify-center rounded-full bg-[#fcf9f3]/80 text-[#3a4a4e]">{icon}</span>
      </div>
      <h2 className="font-display mt-auto pt-10 text-[34px] leading-[1.05]">{title}</h2>
      <p className="mt-2 text-[15px] leading-6 text-[#3a4a4e]">{body}</p>
      <span className="mt-6 inline-flex h-11 w-fit items-center justify-center rounded-[10px] bg-[#0d0c0b] px-5 text-[14px] font-medium text-white transition-colors group-hover:bg-[#2a2622]">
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
