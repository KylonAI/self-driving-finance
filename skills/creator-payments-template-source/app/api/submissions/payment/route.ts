import { json, rateLimited, readJsonBody } from "@/lib/creator/api";
import { insertPaymentDetails } from "@/lib/creator/server";
import { readPaymentForm, validatePaymentForm } from "@/lib/creator/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (rateLimited(request, "payment")) return json({ error: "rate_limited", message: "Too many submissions. Try again in a few minutes." }, 429);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "invalid_body", message: "Send the form as JSON." }, 400);
  const values = readPaymentForm(body);
  if (values.website) return json({ ok: true, id: "ignored" }, 201);
  const errors = validatePaymentForm(values);
  if (Object.keys(errors).length) return json({ error: "validation_failed", fields: errors }, 422);
  try {
    const id = await insertPaymentDetails(values);
    return json({ ok: true, id }, 201);
  } catch (error) {
    console.error("payment submission failed", error instanceof Error ? error.message : error);
    return json({ error: "server_error", message: "We could not save your details. Please try again." }, 500);
  }
}
