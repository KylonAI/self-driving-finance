"use client";
import {KylonLink} from "@/components/kylon-link";
import {memberUrl,type Payment} from "@/lib/payments/schema";
// A person or Agent written the way Kylon writes them: @Name. People link to their profile.
export function Person({id,name}:{id:string|null;name:string|null}){
 const label=`@${name||"Member"}`;
 if(id&&id.startsWith("user_")) return <KylonLink className="person" href={memberUrl(id)}>{label}</KylonLink>;
 return <span className="person">{label}</span>;
}
// Who asked for a payment, and the Agent that relayed it if any: "@Requester via @APAgent".
// compact (list rows): the relay moves to the hover so the row stays on one line.
export function Requester({p,compact=false}:{p:Pick<Payment,"requester_id"|"requester_name"|"requested_via"|"requested_via_name">;compact?:boolean}){
 const viaName=p.requested_via?`@${p.requested_via_name||"Agent"}`:null;
 const via=viaName&&!compact?<span className="via"> via <Person id={p.requested_via} name={p.requested_via_name??null}/></span>:null;
 const who=p.requester_id?<Person id={p.requester_id} name={p.requester_name}/>:<>{p.requester_name||"Not recorded"}</>;
 return <span title={viaName?`via ${viaName}`:undefined}>{who}{via}</span>;
}
