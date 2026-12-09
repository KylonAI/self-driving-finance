"use client";

import { cn } from "@/lib/utils";
import { useSetLang, type Lang } from "@/lib/creator/i18n";

export function LangToggle({ lang }: { lang: Lang }) {
  const setLang = useSetLang();
  const options: { id: Lang; label: string }[] = [
    { id: "en", label: "English" },
    { id: "ja", label: "日本語" },
  ];
  return (
    <div role="group" aria-label="Language" className="inline-flex shrink-0 rounded-full border border-[#d1d5db] bg-[#f8f9fa] p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.id}
          aria-pressed={lang === o.id}
          onClick={() => setLang(o.id)}
          className={cn(
            "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
            lang === o.id ? "bg-[#111827] text-white" : "text-[#4b5563] hover:text-[#111827]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
