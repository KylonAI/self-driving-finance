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
    <div role="group" aria-label="Language" className="inline-flex shrink-0 rounded-full border border-[#3a251929] bg-white/70 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.id}
          aria-pressed={lang === o.id}
          onClick={() => setLang(o.id)}
          className={cn(
            "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
            lang === o.id ? "bg-[#0d0c0b] text-white" : "text-[#4c5f63] hover:text-[#0d0c0b]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
