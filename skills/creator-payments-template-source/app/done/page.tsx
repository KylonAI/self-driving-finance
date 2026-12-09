"use client";

import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HeroArt } from "@/components/hero-art";
import { InvoicePanel } from "@/components/invoice-panel";
import { LangToggle } from "@/components/lang-toggle";
import { strings, useLang, withLang } from "@/lib/creator/i18n";

function Done() {
  const params = useSearchParams();
  const form = params.get("form") === "post" ? "post" : "payment";
  const handle = params.get("handle");
  const q = handle ? `?handle=${encodeURIComponent(handle)}` : "";
  const lang = useLang();
  const t = strings(lang);

  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-5 pt-4 pb-24 text-center">
      <HeroArt className="h-[160px] w-full" position="50% 45%" />
      <div className="mt-6"><LangToggle lang={lang} /></div>
      <h1 className="font-display mt-6 text-[40px] leading-[1.15]">
        {form === "payment" ? t.doneTitlePayment : t.doneTitlePost}
      </h1>
      <p className="mt-4 text-[15px] leading-6 text-[#4c5f63]">
        {form === "payment" ? t.doneBodyPayment : t.doneBodyPost}
      </p>
      {form === "payment" ? (
        <div className="mt-8 flex w-full justify-center">
          <InvoicePanel lang={lang} />
        </div>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {form === "payment" ? (
          <Link href={withLang(`/post${q}`, lang) as Route} className="inline-flex h-11 items-center rounded-[10px] border border-[#3a251929] bg-[#fcf9f3] px-6 text-[15px] font-medium text-[#0d0c0b] hover:bg-white">
            {t.donePosted}
          </Link>
        ) : null}
        <Link href={withLang(`/${q}`, lang) as Route} className="inline-flex h-11 items-center rounded-[10px] border border-[#3a251929] bg-[#fcf9f3] px-6 text-[15px] font-medium text-[#0d0c0b] hover:bg-white">
          {t.doneBack}
        </Link>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Done />
    </Suspense>
  );
}
