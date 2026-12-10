"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

export interface TeamRecord {
  entity_id: string;
  record_id: string;
  data: Record<string, string | number | null>;
  created_at?: string;
  updated_at?: string;
}

export class TeamOnlyError extends Error {
  /** True when the caller is a workspace member but not a payment admin. */
  readonly adminOnly: boolean;
  constructor(code: string) {
    super(code);
    this.adminOnly = code === "admin_only";
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new TeamOnlyError(body.error === "admin_only" ? "admin_only" : "team_only");
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return (await res.json()) as T;
}

export function usePayments() {
  return useQuery({
    queryKey: queryKeys.team.payments(),
    queryFn: () => getJson<{ records: TeamRecord[] }>("/api/payment-details?limit=500").then((b) => b.records),
    staleTime: 30_000,
    retry: (count, error) => !(error instanceof TeamOnlyError) && count < 2,
  });
}

export function usePosts() {
  return useQuery({
    queryKey: queryKeys.team.posts(),
    queryFn: () => getJson<{ records: TeamRecord[] }>("/api/post-submissions?limit=500").then((b) => b.records),
    staleTime: 30_000,
    retry: (count, error) => !(error instanceof TeamOnlyError) && count < 2,
  });
}

export function usePayment(id: string) {
  return useQuery({
    queryKey: queryKeys.team.payment(id),
    queryFn: () => getJson<TeamRecord>(`/api/payment-details/${encodeURIComponent(id)}`),
    retry: (count, error) => !(error instanceof TeamOnlyError) && count < 2,
  });
}

export function useUpdateRecord(entity: "payment_details" | "post_submissions") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, string | number | null> }) => {
      const path = entity === "payment_details" ? "payment-details" : "post-submissions";
      const res = await fetch(`/api/${path}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Update failed");
      return (await res.json()) as TeamRecord;
    },
    onSuccess: (record) => {
      if (entity === "payment_details") {
        qc.setQueryData(queryKeys.team.payment(record.record_id), record);
        void qc.invalidateQueries({ queryKey: queryKeys.team.payments() });
      } else {
        void qc.invalidateQueries({ queryKey: queryKeys.team.posts() });
      }
    },
  });
}

export class AdminOnlyError extends Error {}

export interface MatchCheck {
  state: "live" | "not_found" | "not_x" | "error";
  status_id: string | null;
  url_handle: string | null;
  author: string | null;
  posted_at: string | null;
  quoted_id: string | null;
  quoted_author: string | null;
  likes: number | null;
  text: string | null;
}

export interface MatchRow {
  handle: string;
  handle_key: string;
  full_name: string | null;
  payment: null | {
    id: string;
    status: string;
    fee_usd: number | null;
    method: string | null;
    submitted_at: string | null;
    deposit_paid_on: string | null;
    final_paid_on: string | null;
  };
  posts: { id: string; url: string; status: string; submitted_at: string | null; check: MatchCheck; issues: string[] }[];
  verdict: "ready" | "check" | "no_post" | "no_payment" | "paid";
  issues: string[];
}

export interface RosterStatus {
  handle: string;
  handle_key: string;
  tier: "core" | "partner";
  source: string | null;
  fee_usd: number | null;
  quote_url: string | null;
  quote_posted_at: string | null;
  quote_views: number | null;
}

export interface XSyncSummary {
  synced_at: string | null;
  complete: boolean;
  roster: RosterStatus[];
  quoted_handles: string[];
  quote_mix?: QuoteMixGroup[];
}

export interface QuoteMixGroup {
  key: "direct" | "agency" | "unpaid";
  accounts: number;
  posts: number;
  views: number;
  by_source: { source: string; accounts: number }[];
  top: { handle: string; views: number; source: string }[];
}


export interface MatchResponse {
  checked_at: string;
  launch_post_ids: string[];
  rows: MatchRow[];
  x_sync: XSyncSummary | null;
}

export function useTeamAccess() {
  return useQuery({
    queryKey: queryKeys.team.access(),
    queryFn: async () => {
      const res = await fetch("/api/team/me", { headers: { accept: "application/json" } });
      if (!res.ok) return { team: false, admin: false };
      const body = (await res.json()) as { team?: boolean; admin?: boolean };
      return { team: Boolean(body.team), admin: Boolean(body.admin) };
    },
    staleTime: 10 * 60_000,
  });
}

export async function fetchMatch(fresh: boolean): Promise<MatchResponse> {
  const res = await fetch(`/api/team/match${fresh ? "?fresh=1" : ""}`, { headers: { accept: "application/json" } });
  if (res.status === 403) throw new AdminOnlyError("admin_only");
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return (await res.json()) as MatchResponse;
}

export function useMatch() {
  return useQuery({
    queryKey: queryKeys.team.match(),
    queryFn: () => fetchMatch(false),
    staleTime: 60_000,
    retry: (count, error) => !(error instanceof AdminOnlyError) && count < 1,
  });
}

export type BoardGroup = "chase" | "ready" | "inflight" | "waiting" | "paid";

export interface BoardPerson {
  handle: string;
  handle_key: string;
  tier: "core" | "partner";
  source: string;
  direct: boolean;
  fee_usd: number | null;
  post: { state: "quote" | "link" | "none"; url: string | null; posted_at: string | null };
  payment: null | { id: string; method: string | null; status: string; country: string | null; missing: string[]; submitted_at: string | null };
  tickets: { ref_no: number | null; status: string; amount: number | null; currency: string | null; next_step: string | null }[];
  group: BoardGroup;
}

export interface Board {
  generated_at: string;
  x_synced_at: string | null;
  vp_synced_at: string | null;
  summary: {
    direct: number;
    direct_posted: number;
    direct_payment: number;
    direct_ticket: number;
    direct_paid: number;
    direct_fee_usd: number;
    agency: number;
    agency_posted: number;
    partner: number;
    partner_posted: number;
  };
  people: BoardPerson[];
}

/** Live payment board; refetches every minute while open so new submissions and syncs show up without a reload. */
export function useBoard() {
  return useQuery({
    queryKey: queryKeys.team.board(),
    queryFn: async () => {
      const res = await fetch("/api/team/board", { headers: { accept: "application/json" } });
      if (res.status === 403) throw new AdminOnlyError("admin_only");
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      return (await res.json()) as Board;
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    retry: (count, error) => !(error instanceof AdminOnlyError) && count < 2,
  });
}
