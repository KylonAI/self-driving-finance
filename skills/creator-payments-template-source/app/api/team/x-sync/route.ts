import { json, readJsonBody } from "@/lib/creator/api";
import { saveSync, validatePosts, xSyncSummary } from "@/lib/creator/x-sync";
import { requireAdmin } from "@/lib/admin-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return json(await xSyncSummary());
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const { posts, errors } = validatePosts(body.posts);
  if (errors.length) return json({ error: "validation_failed", errors }, 422);
  const result = await saveSync(posts, body.complete !== false);
  return json({ ok: true, ...result });
}
