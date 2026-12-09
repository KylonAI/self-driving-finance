"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { queryKeys } from "@/lib/query-keys";

const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME || "Creator Payments";

export function useIsTeam() {
  return useQuery({
    queryKey: queryKeys.team.me(),
    queryFn: async () => {
      const res = await fetch("/api/team/me", { headers: { accept: "application/json" } });
      if (!res.ok) return false;
      const body = (await res.json()) as { team?: boolean };
      return Boolean(body.team);
    },
    staleTime: 10 * 60_000,
  });
}

export function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const team = useIsTeam();
  const onTeam = pathname.startsWith("/team");

  return (
    <div className="min-h-dvh bg-[#f7f8fa] text-[#111827]">
      <header className="border-b border-[#e5e7eb] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5" aria-label={`${BRAND_NAME} home`}>
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#111827] text-white">
              <Wallet className="size-4" />
            </span>
            <span className="text-[16px] font-semibold tracking-[-0.02em] text-[#111827]">{BRAND_NAME}</span>
          </Link>
          {team.data ? (
            <Link
              href={onTeam ? "/" : "/team"}
              className="rounded-full border border-[#d1d5db] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              {onTeam ? "Creator view" : "Team view"}
            </Link>
          ) : null}
        </div>
      </header>
      {children}
    </div>
  );
}
