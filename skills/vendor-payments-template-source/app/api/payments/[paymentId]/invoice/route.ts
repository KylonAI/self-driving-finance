import { requestActor, describeRequestActor } from "@/lib/kylon/request-actor";
import { paymentViewer, errorResponse, HttpError } from "@/lib/vendor/auth";
import { assertSameOrigin, INVOICE_MAX_BYTES, readInvoice, removeInvoice, saveInvoice } from "@/lib/payments/server";
import { paymentIdFrom } from "@/lib/payments/detail";
export const runtime = "nodejs";
type Context = { params: Promise<{ paymentId: string }> };
const LIMIT = INVOICE_MAX_BYTES + 1024 * 1024;
export async function GET(request: Request, context: Context) {
 try {
  const viewer = await paymentViewer(request);
  const file = await readInvoice(viewer, paymentIdFrom((await context.params).paymentId));
  return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.type, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
 } catch (error) { return errorResponse(error); }
}
// multipart/form-data with one "invoice" file.
export async function POST(request: Request, context: Context) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  const id = paymentIdFrom((await context.params).paymentId);
  if (Number(request.headers.get("content-length") ?? 0) > LIMIT) throw new HttpError(413, "The invoice must be smaller than 3 MB.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Choose an invoice file.");
  const chunks: Buffer[] = []; let size = 0;
  for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > LIMIT) { await reader.cancel(); throw new HttpError(413, "The invoice must be smaller than 3 MB."); } chunks.push(Buffer.from(part.value)); }
  let form: FormData;
  try { form = await new Request(request.url, { method: "POST", headers: { "Content-Type": request.headers.get("content-type") ?? "" }, body: Buffer.concat(chunks) }).formData(); }
  catch { throw new HttpError(400, "Send the invoice as a form upload."); }
  const file = form.get("invoice");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an invoice file.");
  await saveInvoice(viewer, describeRequestActor(requestActor(request)), id, { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
export async function DELETE(request: Request, context: Context) {
 try {
  assertSameOrigin(request);
  const viewer = await paymentViewer(request);
  await removeInvoice(viewer, describeRequestActor(requestActor(request)), paymentIdFrom((await context.params).paymentId));
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
