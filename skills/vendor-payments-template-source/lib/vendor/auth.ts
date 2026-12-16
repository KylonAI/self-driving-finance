import "server-only";
import { requestActor } from "@/lib/kylon/request-actor";
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
type RoomMember = {userId?:string;agentDefId?:string|null;displayName?:string};
async function roomRoster(): Promise<RoomMember[]> {
 const base = process.env.KYLON_API_BASE; const workspace = process.env.KYLON_WORKSPACE_ID; const room = process.env.KYLON_ROOM_ID; const token = process.env.KYLON_API_TOKEN;
 if (!base || !workspace || !room || !token) throw new HttpError(503, "Private access verification is unavailable.");
 const response = await fetch(`${base}/workspaces/${workspace}/rooms/${room}/members`, {headers: {Authorization: `Bearer ${token}`}, cache: "no-store", signal: AbortSignal.timeout(8000)});
 if (!response.ok) { console.warn("vendor_member_check", {status:response.status}); throw new HttpError(503, "Private access verification is unavailable."); }
 const body = await response.json();
 if (!Array.isArray(body.members)) throw new HttpError(503, "Private access verification is unavailable.");
 return body.members as RoomMember[];
}
function rosterNames(members: RoomMember[]) {
 const names = new Map<string,string>();
 for (const m of members) {
  if (typeof m.displayName !== "string" || !m.displayName) continue;
  if (typeof m.userId === "string") names.set(m.userId, m.displayName);
  // Agents are named by their short name ("AP Agent - Accounts Payable" -> "AP Agent").
  if (typeof m.agentDefId === "string" && m.agentDefId) names.set(m.agentDefId, m.displayName.split(" - ")[0].trim() || m.displayName);
 }
 return names;
}
// Room roster from Kylon, checked on every private request. Display names double as a
// fallback for people and Agents the viewer's own profile lookup cannot resolve.
export async function requireRoomMemberWithRoster(request: Request): Promise<{actor:string;names:Map<string,string>}> {
 const actor = requestActor(request).actorId;
 if (!actor) throw new HttpError(401, "Sign in to Kylon to open the private inbox.");
 const members = await roomRoster();
 if (!members.some(m => m.userId === actor || m.agentDefId === actor)) throw new HttpError(403, "Restricted to vendor-payment Room members.");
 return {actor, names: rosterNames(members)};
}
export async function requireRoomMember(request: Request): Promise<string> { return (await requireRoomMemberWithRoster(request)).actor; }
// The App is visible to this workspace only, so any signed-in caller is a workspace member.
// Everyone may file payment requests and follow their own; the vendor-payment Room
// roster decides who sees and works on everyone's requests.
export type PaymentViewer = {actor:string; member:boolean; human:boolean; delegated:boolean; names:Map<string,string>; people:Map<string,string>; agents:Set<string>};
export async function paymentViewer(request: Request): Promise<PaymentViewer> {
 const {actorId: actor, delegated} = requestActor(request);
 if (!actor) throw new HttpError(401, "Sign in to Kylon.");
 const members = await roomRoster();
 const member = members.some(m => m.userId === actor || m.agentDefId === actor);
 const human = actor.startsWith("user_");
 // Agents outside the Room may only act for a person in a live turn.
 if (!member && !human) throw new HttpError(403, "Ask on behalf of a person, or from the vendor-payment Room.");
 const names = rosterNames(members);
 const people = new Map(members.flatMap(m => m.userId?.startsWith("user_") ? [[m.userId, names.get(m.userId) ?? "Room member"] as [string,string]] : []));
 const agents = new Set(members.flatMap(m => m.agentDefId ? [m.agentDefId] : []));
 return {actor, member, human, delegated, names, people, agents};
}
export function errorResponse(error: unknown) { if (!(error instanceof HttpError)) console.warn("vendor_api_error", {code:(error as {code?:string})?.code ?? null, name:error instanceof Error ? error.name : typeof error}); return Response.json({error: error instanceof HttpError ? error.message : "We could not complete this request. Please try again."}, {status:error instanceof HttpError ? error.status : 503, headers:{"Cache-Control":"no-store"}}); }
