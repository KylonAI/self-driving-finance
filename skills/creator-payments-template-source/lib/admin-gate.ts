import "server-only";

import { NextResponse } from "next/server";
import { requestActor } from "@/lib/kylon/request-actor";

// The payment-vs-post check shows payout amounts next to post verification and
// is limited to the people and agents configured in PAYMENT_ADMIN_IDS.
export const PAYMENT_ADMIN_IDS = new Set<string>(
  (process.env.PAYMENT_ADMIN_IDS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
);

export function isAdminRequest(request: Request): boolean {
  const { actorId } = requestActor(request);
  return Boolean(actorId && PAYMENT_ADMIN_IDS.has(actorId));
}

export function requireAdmin(request: Request): NextResponse | null {
  if (isAdminRequest(request)) return null;
  return NextResponse.json(
    { error: "admin_only", message: "Only payment admins can open the payment vs post check." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
