import { errorResponse, requireRoomMember } from "@/lib/vendor/auth";
import { dashboard } from "@/lib/payments/dashboard";
export const runtime = "nodejs";
export async function GET(request: Request) {
 try {
  await requireRoomMember(request);
  return Response.json(await dashboard(), { headers: { "Cache-Control": "no-store" } });
 } catch (error) { return errorResponse(error); }
}
