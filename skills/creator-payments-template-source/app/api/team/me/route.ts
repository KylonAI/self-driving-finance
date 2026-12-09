import { json } from "@/lib/creator/api";
import { isTeamRequest } from "@/lib/team-gate";
import { isAdminRequest } from "@/lib/admin-gate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const team = await isTeamRequest(request);
  return json({ team, admin: team && isAdminRequest(request) });
}
