"use client";
import {useState} from "react";
import {useMutation} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {readApi} from "@/lib/vendor/client";
import type {ApprovalState} from "@/lib/payments/approval-rules";
import type {Payment,Viewer} from "@/lib/payments/schema";

// One line on where the approval stands: who still needs to approve, or who did.
export function approvalLine(state:ApprovalState|null|undefined,short=false){
 if(!state) return "";
 const names=(ids:string[],join=" and ")=>ids.map(id=>state.names[id]??"someone").join(join);
 if(!Object.keys(state.names).length) return "Approvers not set yet";
 if(state.complete) return `Approved by ${names(state.approved_by)}`;
 if(state.needed===1) return "Needs 1 approver";
 if(state.approved_by.length) return short?`${names(state.approved_by)} ✓ · needs ${names(state.waiting_for," or ")}`:`${names(state.approved_by)} approved · waiting for ${names(state.waiting_for," or ")}`;
 return "Needs 2 approvers";
}
// The viewer can still approve when the request waits for approval and their approval is not in yet.
export function canDecide(me:Viewer|undefined,payment:Payment,state:ApprovalState|null|undefined){
 return !!me?.approver&&payment.status==="awaiting_approval"&&!!payment.amount&&!payment.airwallex_transfer_id&&!state?.approved_by.includes(me.actor);
}
export function postDecision(payment:Payment,kind:"approve"|"reject",body:Record<string,unknown>){
 return readApi<unknown>(`/api/payments/${encodeURIComponent(payment.id)}/${kind}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_updated_at:payment.updated_at,...body})});
}

// Approve in one click, like the card in the thread; Reject asks for a reason first.
export function DecisionButtons({payment,onDone,compact=false}:{payment:Payment;onDone:()=>void;compact?:boolean}){
 const [rejecting,setRejecting]=useState(false);
 const [reason,setReason]=useState("");
 const approve=useMutation({mutationFn:()=>postDecision(payment,"approve",{}),onSuccess:onDone});
 const reject=useMutation({mutationFn:()=>postDecision(payment,"reject",{reason:reason.trim()}),onSuccess:onDone});
 const busy=approve.isPending||reject.isPending;
 const error=approve.error??reject.error;
 if(rejecting) return <form className={compact?"decide compact":"decide"} onSubmit={e=>{e.preventDefault();if(reason.trim()&&!busy)reject.mutate();}}>
  <input className="control" autoFocus maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why not? The AP Agent tells the requester." aria-label="Reason for not approving"/>
  <div className="actions"><Button type="submit" variant="destructive" size={compact?"sm":"default"} disabled={!reason.trim()||busy}>{reject.isPending?"Sending…":"Reject"}</Button><Button type="button" variant="ghost" size={compact?"sm":"default"} onClick={()=>{setRejecting(false);setReason("");}}>Cancel</Button></div>
  {error&&<p className="error inline" role="alert">{error.message}</p>}
 </form>;
 return <div className={compact?"decide compact":"decide"}>
  <div className="actions"><Button type="button" size={compact?"sm":"default"} disabled={busy} onClick={()=>approve.mutate()}>{approve.isPending?"Approving…":"Approve"}</Button><Button type="button" variant="outline" size={compact?"sm":"default"} disabled={busy} onClick={()=>setRejecting(true)}>Reject</Button></div>
  {error&&<p className="error inline" role="alert">{error.message}</p>}
 </div>;
}
