import "server-only";

import { NextResponse } from "next/server";
import { requestActor } from "@/lib/kylon/request-actor";

// Bank details are only readable by people and agents in this Kylon workspace.
// Kylon's middleware sets the caller header; anonymous visitors never pass.

let cache: { ids: Set<string>; at: number } | null = null;
const TTL_MS = 5 * 60_000;

async function workspaceMemberIds(): Promise<Set<string> | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.ids;
  const apiBase = (process.env.KYLON_API_BASE || "").replace(/\/+$/, "");
  const workspaceId = process.env.KYLON_WORKSPACE_ID || process.env.WORKSPACE_ID;
  const token = process.env.KYLON_API_TOKEN;
  if (!apiBase || !workspaceId || !token) return null;
  try {
    const res = await fetch(`${apiBase}/workspaces/${encodeURIComponent(workspaceId)}/members`, {
      headers: { accept: "application/json", "x-api-key": token },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { members?: Array<{ userId?: string | null; agentDefId?: string | null }> };
    const ids = new Set<string>();
    for (const m of body.members ?? []) {
      if (m.userId) ids.add(m.userId);
      if (m.agentDefId) ids.add(m.agentDefId);
    }
    cache = { ids, at: Date.now() };
    return ids;
  } catch {
    return null;
  }
}

export async function isTeamRequest(request: Request): Promise<boolean> {
  const { actorId, callerId } = requestActor(request);
  if (!actorId && !callerId) return false;
  const ids = await workspaceMemberIds();
  if (!ids) return false;
  return Boolean((actorId && ids.has(actorId)) || (callerId && ids.has(callerId)));
}

export async function requireTeam(request: Request): Promise<NextResponse | null> {
  if (await isTeamRequest(request)) return null;
  return NextResponse.json(
    { error: "team_only", message: "Only workspace members can view submissions." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
