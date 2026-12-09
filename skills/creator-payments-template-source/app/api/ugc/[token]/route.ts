import { json, rateLimited } from "@/lib/creator/api";
import { getInvite, publicSummary, readUgcForm, saveProfile, screenProfile, type TaxFile } from "@/lib/ugc/server";
import { validateTaxDetails, validateUgcPayment } from "@/lib/ugc/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_FILE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

type Ctx = { params: Promise<{ token: string }> };

/** What the page needs to greet the creator: name, email, country to prefill, and what they sent before. */
export async function GET(_request: Request, { params }: Ctx) {
  const { token } = await params;
  const invite = await getInvite(token);
  if (!invite) return json({ error: "not_found" }, 404);
  return json({
    name: invite.name, email: invite.email, country: invite.country, applicationId: invite.application_id,
    submitted: await publicSummary(token),
  });
}

/** multipart/form-data: "form" (JSON of the fields) and an optional "tax_file". */
export async function POST(request: Request, { params }: Ctx) {
  const { token } = await params;
  if (rateLimited(request, `ugc:${token}`, 10)) return json({ error: "rate_limited", message: "Too many submissions. Try again in a few minutes." }, 429);
  const invite = await getInvite(token);
  if (!invite) return json({ error: "not_found", message: "This link is not valid." }, 404);
  let data: FormData;
  try { data = await request.formData(); } catch { return json({ error: "invalid_body" }, 400); }
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(String(data.get("form") ?? "{}")); } catch { return json({ error: "invalid_body" }, 400); }
  const values = readUgcForm(raw);
  if (values.website) return json({ ok: true }, 201);
  const errors = validateUgcPayment(values);
  const file = data.get("tax_file");
  let tax: TaxFile | null = null;
  if (file && typeof file !== "string" && file.size > 0) {
    if (!FILE_TYPES[file.type]) errors.tax_file = "Upload a PDF, JPG or PNG.";
    else if (file.size > MAX_FILE) errors.tax_file = "The file is over 10 MB.";
    else if (Object.keys(validateTaxDetails(values)).length) Object.assign(errors, validateTaxDetails(values));
    else tax = { name: file.name.replace(/[^\w.() -]/g, "_").slice(0, 120) || `tax-form.${FILE_TYPES[file.type]}`, mime: file.type, bytes: Buffer.from(await file.arrayBuffer()) };
  }
  if (Object.keys(errors).length) return json({ error: "validation_failed", fields: errors }, 422);
  try {
    const id = await saveProfile(invite, values, tax);
    // OFAC screening right after saving; a possible match stops payment until a person checks it.
    await screenProfile(id);
    return json({ ok: true, id, submitted: await publicSummary(token) }, 201);
  } catch (error) {
    console.error("ugc payment submission failed", error instanceof Error ? error.message : error);
    return json({ error: "server_error", message: "We could not save your details. Please try again." }, 500);
  }
}
