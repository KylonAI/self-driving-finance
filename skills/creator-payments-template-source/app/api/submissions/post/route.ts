import { json, rateLimited, readJsonBody } from "@/lib/creator/api";
import { insertPostSubmission } from "@/lib/creator/server";
import { readPostForm, validatePostForm } from "@/lib/creator/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (rateLimited(request, "post", 15)) return json({ error: "rate_limited", message: "Too many submissions. Try again in a few minutes." }, 429);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body", message: "Send the form as JSON." }, 400);
  const values = readPostForm(body);
  if (values.website) return json({ ok: true, id: "ignored" }, 201);
  const errors = validatePostForm(values);
  if (Object.keys(errors).length) return json({ error: "validation_failed", fields: errors }, 422);
  try {
    const id = await insertPostSubmission(values);
    return json({ ok: true, id }, 201);
  } catch (error) {
    console.error("post submission failed", error instanceof Error ? error.message : error);
    return json({ error: "server_error", message: "We could not save your post. Please try again." }, 500);
  }
}
