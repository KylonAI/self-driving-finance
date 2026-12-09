"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Wallet } from "lucide-react";

export type CreatorThread = { handle_key: string; kind: string; label: string; url: string; title: string | null };

export function useCreatorThreads() {
  return useQuery({
    queryKey: ["team", "creator_threads"],
    queryFn: async () => {
      const res = await fetch("/api/team/threads");
      if (!res.ok) throw new Error(String(res.status));
      const { threads } = (await res.json()) as { threads: CreatorThread[] };
      const by = new Map<string, CreatorThread[]>();
      for (const t of threads) by.set(t.handle_key, [...(by.get(t.handle_key) ?? []), t]);
      return by;
    },
    staleTime: 60_000,
  });
}

export function ThreadChips({ threads }: { threads: CreatorThread[] | undefined }) {
  if (!threads?.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {threads.map((t) => (
        <a
          key={t.url}
          href={t.url}
          target="_blank"
          rel="noreferrer"
          title={t.title ?? t.label}
          onClick={(e) => e.stopPropagation()}
          className={
            t.kind === "payment"
              ? "inline-flex items-center gap-1 rounded-full border border-[#E7C9A0] bg-[#FBF2DA] px-2 py-0.5 text-[11px] font-medium text-[#8A5A1C] hover:border-[#8A5A1C]"
              : "inline-flex items-center gap-1 rounded-full border border-[color:var(--line-soft)] bg-white px-2 py-0.5 text-[11px] font-medium text-[#3a4a4e] hover:border-[#3a4a4e]"
          }
        >
          {t.kind === "payment" ? <Wallet className="size-3" /> : <MessageSquare className="size-3" />}
          {t.label}
        </a>
      ))}
    </div>
  );
}
