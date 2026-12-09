import "server-only";

import { NextResponse } from "next/server";

const NO_STORE = { "Cache-Control": "no-store" };
const hits = new Map<string, number[]>();

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function rateLimited(request: Request, bucket: string, max = 8, windowMs = 10 * 60_000): boolean {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function pageParams(request: Request) {
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100) || 100, 1), 500);
  const cursor = url.searchParams.get("cursor");
  const offset = cursor ? Math.max(Number(Buffer.from(cursor, "base64url").toString("utf8")) || 0, 0) : 0;
  const handle = url.searchParams.get("handle") ?? undefined;
  return { limit, offset, handle };
}

export function nextCursor(offset: number, limit: number, hasMore: boolean) {
  return hasMore ? Buffer.from(String(offset + limit), "utf8").toString("base64url") : undefined;
}
