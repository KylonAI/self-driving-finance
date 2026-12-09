import { json } from "@/lib/creator/api";
import { buildBoard } from "@/lib/creator/board";
import { requireAdmin } from "@/lib/admin-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return json(await buildBoard());
}
