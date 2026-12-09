"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
// Bundled (served from /_next/static) so the logo also loads inside access-protected previews.
import kylonLogo from "@/public/brand/kylon-logo.svg";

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
    <div className="parchment min-h-dvh text-[#0d0c0b]">
      <header>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center" aria-label="Kylon creator payments home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={kylonLogo.src} alt="Kylon" className="h-7 w-auto" />
          </Link>
          {team.data ? (
            <Link
              href={onTeam ? "/" : "/team"}
              className="rounded-full border border-[#3a251929] bg-[#fcf9f3] px-3.5 py-1.5 text-[13px] font-medium text-[#3a4a4e] hover:bg-white"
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
