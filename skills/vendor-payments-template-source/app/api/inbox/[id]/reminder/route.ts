import {requireRoomMember,errorResponse,HttpError} from "@/lib/vendor/auth";
import {assertSameOrigin} from "@/lib/payments/server";
import {getSubmission} from "@/lib/vendor/server";
import {deliverSubmissionReminder,reminderStatus} from "@/lib/vendor/reminders";
export const runtime="nodejs";
async function check(request:Request,params:Promise<{id:string}>) {
 await requireRoomMember(request); const {id}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) throw new HttpError(400,"Invalid submission.");
 if(!await getSubmission(id)) throw new HttpError(404,"Submission not found.");return id;
}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
 try {const id=await check(request,params);return Response.json({reminder:await reminderStatus(id)},{headers:{"Cache-Control":"no-store"}});}
 catch(error){return errorResponse(error);}
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
 try {assertSameOrigin(request);const id=await check(request,params);const status=await reminderStatus(id);
 if(status.state!=="failed") throw new HttpError(409,"Only a definitely failed reminder can be retried. Old, delivered or uncertain notices are not resent.");
 return Response.json({reminder:await deliverSubmissionReminder(id,true)},{headers:{"Cache-Control":"no-store"}});}
 catch(error){return errorResponse(error);}
}
