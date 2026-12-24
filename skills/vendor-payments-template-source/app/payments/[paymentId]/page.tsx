"use client";
import Link from "next/link";
import type {Route} from "next";
import {useState,type FormEvent} from "react";
import {useParams} from "next/navigation";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {VendorFrame} from "@/components/vendor-frame";
import {Button} from "@/components/ui/button";
import {KylonLink} from "@/components/kylon-link";
import {BackButton} from "@/components/back-button";
import {Requester} from "@/components/person";
import {PaymentProgress,StatusBadge} from "@/components/payment-status";
import {queryKeys} from "@/lib/query-keys";
import {readApi} from "@/lib/vendor/client";
import {useViewer} from "@/lib/payments/use-viewer";
import {categories,categoryLabels,entities,entityLabels,fileUrl,instantLabel,longDate,memberUrl,messageUrl,money,paymentStatuses,refLabel,statusHelp,statusLabels,threadUrl,type Payment,type PaymentEvent,type Viewer} from "@/lib/payments/schema";
import type {Handoff} from "@/lib/payments/handoff-rules";
import type {ApprovalState} from "@/lib/payments/approval-rules";
import {DecisionButtons,approvalLine,canDecide} from "@/components/approval-controls";

type Detail={payment:Payment;events:(PaymentEvent&{actor_name?:string|null})[];handoff?:Handoff|null;approval?:ApprovalState|null};
const EDITABLE=["status","next_step","paying_entity","rail","provider_ref","sent_on","paid_on","payment_note","payee","purpose","category","amount","currency","requested_on","due_on","issued_on","invoice_number","invoice_file_id","thread_root_id","airwallex_transfer_id","amount_sent","amount_sent_currency","fee","fee_currency","discrepancy","settled_at","settled_basis"] as const;
type Form=Record<(typeof EDITABLE)[number],string>;
// What someone outside the vendor-payment Room can change on their own request.
const REQUESTER_EDITABLE=["payee","purpose","category","amount","currency","due_on","issued_on","invoice_number","paying_entity","next_step"] as const;
// settled_at is an instant; the form edits it in the viewer's local time.
const toLocalInput=(iso:string|null)=>{if(!iso)return "";const d=new Date(iso);const pad=(n:number)=>String(n).padStart(2,"0");return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const toForm=(p:Payment):Form=>Object.fromEntries(EDITABLE.map(k=>[k,k==="settled_at"?toLocalInput(p.settled_at):(p[k as keyof Payment] as string|null)??""])) as Form;

function Fact({label,children}:{label:string;children:React.ReactNode}){return <div><dt>{label}</dt><dd>{children}</dd></div>}

function UpdateForm({payment,onSaved}:{payment:Payment;onSaved:(d:Detail)=>void}){
 const [form,setForm]=useState<Form>(()=>toForm(payment));
 const [note,setNote]=useState("");
 const set=(k:keyof Form)=>(e:{target:{value:string}})=>setForm(f=>({...f,[k]:e.target.value}));
 const mutation=useMutation({mutationFn:(body:Record<string,unknown>)=>readApi<Detail>(`/api/payments/${encodeURIComponent(payment.id)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),onSuccess:onSaved});
 const original=toForm(payment);
 const changed=EDITABLE.filter(k=>form[k]!==original[k]);
 function submit(e:FormEvent){e.preventDefault();if(mutation.isPending||(!changed.length&&!note.trim()))return;const body:Record<string,unknown>=Object.fromEntries(changed.map(k=>[k,form[k]===""?null:k==="settled_at"?new Date(form[k]).toISOString():form[k]]));if(note.trim())body.note=note.trim();mutation.mutate(body);}
 return <form onSubmit={submit} className="updateform">
  <div className="formgrid">
   <label className="field">Status<select className="control" value={form.status} onChange={set("status")}>{paymentStatuses.map(s=><option key={s} value={s}>{statusLabels[s]}</option>)}</select><span className="help">{statusHelp[form.status as keyof typeof statusHelp]}</span></label>
   <label className="field">Paying entity<select className="control" value={form.paying_entity} onChange={set("paying_entity")}><option value="">Not set</option>{entities.map(e=><option key={e} value={e}>{entityLabels[e]}</option>)}</select></label>
   <label className="field full">Next step<textarea className="control area" value={form.next_step} maxLength={2000} onChange={set("next_step")} placeholder="What is this waiting on, and who has it?"/></label>
   <label className="field">Paid via<input className="control" value={form.rail} maxLength={160} onChange={set("rail")} placeholder="e.g. Airwallex US · ACH"/></label>
   <label className="field">Provider reference<input className="control" value={form.provider_ref} maxLength={160} onChange={set("provider_ref")} placeholder="e.g. P261009-BQKDD75"/></label>
   <label className="field">Sent on<input className="control" type="date" value={form.sent_on} onChange={set("sent_on")}/></label>
   <label className="field">Paid on<input className="control" type="date" value={form.paid_on} onChange={set("paid_on")}/><span className="help">Left empty, marking Paid records today.</span></label>
   <label className="field full">Payment note<textarea className="control area" value={form.payment_note} maxLength={2000} onChange={set("payment_note")} placeholder="Fees, exchange rate, anything finance should know. No bank account numbers."/></label>
  </div>
  <details className="moredetails" open={Boolean(payment.discrepancy)}><summary>Airwallex reconciliation</summary><p className="help">The Finance Agent&apos;s Airwallex webhook and daily check fill these from the provider. Edit only to correct a link or to clear a resolved mismatch.</p><div className="formgrid">
   <label className="field full">Airwallex transfer id<input className="control" value={form.airwallex_transfer_id} maxLength={36} onChange={set("airwallex_transfer_id")} placeholder="Full transfer UUID"/></label>
   <label className="field">Amount sent<input className="control" inputMode="decimal" value={form.amount_sent} onChange={set("amount_sent")}/></label>
   <label className="field">Sent currency<input className="control" value={form.amount_sent_currency} maxLength={3} onChange={e=>setForm(f=>({...f,amount_sent_currency:e.target.value.toUpperCase()}))}/></label>
   <label className="field">Fee<input className="control" inputMode="decimal" value={form.fee} onChange={set("fee")}/></label>
   <label className="field">Fee currency<input className="control" value={form.fee_currency} maxLength={3} onChange={e=>setForm(f=>({...f,fee_currency:e.target.value.toUpperCase()}))}/></label>
   <label className="field">Settled at<input className="control" type="datetime-local" value={form.settled_at} onChange={set("settled_at")}/><span className="help">Only with evidence. Airwallex PAID alone is not settlement.</span></label>
   <label className="field">Settlement evidence<input className="control" value={form.settled_basis} maxLength={200} onChange={set("settled_basis")} placeholder="e.g. Payee confirmed receipt by email"/></label>
   <label className="field full">Discrepancy<textarea className="control area" value={form.discrepancy} maxLength={2000} onChange={set("discrepancy")} placeholder="Empty when Airwallex matches the request"/></label>
  </div></details>
  <details className="moredetails"><summary>Edit request details</summary><div className="formgrid">
   <label className="field">Payee<input className="control" value={form.payee} maxLength={300} required onChange={set("payee")}/></label>
   <label className="field">Category<select className="control" value={form.category} onChange={set("category")}>{categories.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}</select></label>
   <label className="field full">Purpose<input className="control" value={form.purpose} maxLength={1000} onChange={set("purpose")}/></label>
   <label className="field">Amount<input className="control" inputMode="decimal" value={form.amount} onChange={set("amount")}/></label>
   <label className="field">Currency<input className="control" value={form.currency} maxLength={3} onChange={e=>setForm(f=>({...f,currency:e.target.value.toUpperCase()}))}/></label>
   <label className="field">Requested on<input className="control" type="date" required value={form.requested_on} onChange={set("requested_on")}/></label>
   <label className="field">Due date<input className="control" type="date" value={form.due_on} onChange={set("due_on")}/></label>
   <label className="field">Invoice number<input className="control" value={form.invoice_number} maxLength={160} onChange={set("invoice_number")}/></label>
   <label className="field">Invoice date<input className="control" type="date" value={form.issued_on} onChange={set("issued_on")}/></label>
   <label className="field">Invoice file<input className="control" value={form.invoice_file_id} onChange={set("invoice_file_id")} placeholder="Workspace file link or id"/></label>
   <label className="field full">Thread<input className="control" value={form.thread_root_id} onChange={set("thread_root_id")} placeholder="Link to the vendor-payment thread"/></label>
  </div></details>
  <label className="field full historynote">Note for the history (optional)<input className="control" value={note} maxLength={1000} onChange={e=>setNote(e.target.value)} placeholder="e.g. Approved by dual signers in Airwallex"/></label>
  {mutation.error&&<div className="error" role="alert">{mutation.error.message}</div>}
  <div className="actions"><Button type="submit" disabled={mutation.isPending||(!changed.length&&!note.trim())}>{mutation.isPending?"Saving…":"Save changes"}</Button>{changed.length>0&&<Button type="button" variant="ghost" onClick={()=>{setForm(original);setNote("");}}>Discard</Button>}<span className="help">Saving updates this record only. It does not approve or send a payment.</span></div>
 </form>;
}

function RequesterForm({payment,onSaved}:{payment:Payment;onSaved:(d:Detail)=>void}){
 const toRequesterForm=(p:Payment)=>Object.fromEntries(REQUESTER_EDITABLE.map(k=>[k,(p[k as keyof Payment] as string|null)??""])) as Record<(typeof REQUESTER_EDITABLE)[number],string>;
 const original=toRequesterForm(payment);
 const [form,setForm]=useState(original);
 const set=(k:(typeof REQUESTER_EDITABLE)[number])=>(e:{target:{value:string}})=>setForm(f=>({...f,[k]:e.target.value}));
 const mutation=useMutation({mutationFn:(body:Record<string,unknown>)=>readApi<Detail>(`/api/payments/${encodeURIComponent(payment.id)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),onSuccess:onSaved});
 const changed=REQUESTER_EDITABLE.filter(k=>form[k]!==original[k]);
 function submit(e:FormEvent){e.preventDefault();if(mutation.isPending||!changed.length)return;mutation.mutate(Object.fromEntries(changed.map(k=>[k,form[k]===""?null:form[k]])));}
 return <form onSubmit={submit} className="updateform"><div className="formgrid">
  <label className="field">Payee<input className="control" value={form.payee} maxLength={300} required onChange={set("payee")}/></label>
  <label className="field">Category<select className="control" value={form.category} onChange={set("category")}>{categories.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}</select></label>
  <label className="field full">What it is for<input className="control" value={form.purpose} maxLength={1000} onChange={set("purpose")}/></label>
  <label className="field">Amount<input className="control" inputMode="decimal" value={form.amount} onChange={set("amount")}/></label>
  <label className="field">Currency<input className="control" value={form.currency} maxLength={3} onChange={e=>setForm(f=>({...f,currency:e.target.value.toUpperCase()}))}/></label>
  <label className="field">Invoice number<input className="control" value={form.invoice_number} maxLength={160} onChange={set("invoice_number")}/></label>
  <label className="field">Invoice date<input className="control" type="date" value={form.issued_on} onChange={set("issued_on")}/></label>
  <label className="field">Due date<input className="control" type="date" value={form.due_on} onChange={set("due_on")}/></label>
  <label className="field">Paying company<select className="control" value={form.paying_entity} onChange={set("paying_entity")}><option value="">Not sure</option>{entities.map(e=><option key={e} value={e}>{entityLabels[e]}</option>)}</select></label>
  <label className="field full">Anything the team should know<textarea className="control area" value={form.next_step} maxLength={2000} onChange={set("next_step")} placeholder="Deadlines, contacts, context. No bank account numbers."/></label>
 </div>
 {mutation.error&&<div className="error" role="alert">{mutation.error.message}</div>}
 <div className="actions"><Button type="submit" disabled={mutation.isPending||!changed.length}>{mutation.isPending?"Saving…":"Save changes"}</Button>{changed.length>0&&<Button type="button" variant="ghost" onClick={()=>setForm(original)}>Discard</Button>}</div></form>;
}

// Invoice stored in this App, so people outside the vendor-payment Room can attach it too.
function InvoiceUpload({payment,onDone}:{payment:Payment;onDone:()=>void}){
 const [file,setFile]=useState<File|null>(null);
 const upload=useMutation({mutationFn:async()=>{if(!file)throw new Error("Choose an invoice file.");const body=new FormData();body.set("invoice",file);return readApi<{ok:boolean}>(`/api/payments/${encodeURIComponent(payment.id)}/invoice`,{method:"POST",body});},onSuccess:()=>{setFile(null);onDone();}});
 const remove=useMutation({mutationFn:()=>readApi<{ok:boolean}>(`/api/payments/${encodeURIComponent(payment.id)}/invoice`,{method:"DELETE"}),onSuccess:onDone});
 return <div className="invoiceupload">
  <label className="field">{payment.invoice_sha256?"Replace the invoice":"Attach the invoice"}<input className="control" type="file" accept="application/pdf,image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]??null)}/><span className="help">PDF, PNG or JPEG, up to 3 MB. No ID documents or tax forms.</span></label>
  <div className="actions"><Button type="button" disabled={!file||upload.isPending} onClick={()=>upload.mutate()}>{upload.isPending?"Uploading…":"Upload"}</Button>{payment.invoice_sha256&&<Button type="button" variant="ghost" disabled={remove.isPending} onClick={()=>remove.mutate()}>Remove {payment.invoice_name}</Button>}</div>
  {(upload.error||remove.error)&&<div className="error" role="alert">{(upload.error||remove.error)?.message}</div>}
 </div>;
}

function InvoiceLinks({p,member}:{p:Payment;member:boolean}){
 const links=[
  p.invoice_sha256&&<a key="upload" href={`/api/payments/${encodeURIComponent(p.id)}/invoice`}>{p.invoice_name||"Invoice"}</a>,
  p.invoice_file_id&&<KylonLink key="file" href={fileUrl(p.invoice_file_id)}>Open invoice file</KylonLink>,
  member&&p.submission_id&&p.submission_invoice_name&&<a key="submission" href={`/api/inbox/${encodeURIComponent(p.submission_id)}/invoice`}>From the vendor submission</a>,
 ].filter(Boolean);
 return links.length?<>{links.map((l,i)=><span key={i}> · {l}</span>)}</>:<span className="muted"> · no file attached</span>;
}

// Where the approval stands, the buttons for designated approvers, and whether the approval reached the thread.
function ApprovalPanel({payment,state,me,onSaved,onRefresh}:{payment:Payment;state:ApprovalState;me:Viewer|undefined;onSaved:(d:Detail)=>void;onRefresh:()=>void}){
 const retry=useMutation({mutationFn:()=>readApi<Detail>(`/api/payments/${encodeURIComponent(payment.id)}/approval-handoff`,{method:"POST"}),onSuccess:onSaved});
 const h=state.handoff;
 const who=(id:string)=>state.names[id]??"someone";
 const limit=money(String(state.two_approvals_from_usd),"USD");
 const counting=state.records.filter(r=>r.decision==="approve"&&state.approved_by.includes(r.approver_id));
 return <div className="approvalpanel">
  <p><strong>{approvalLine(state)||"No approvals yet"}</strong>{state.needed===2?<span className="help"> · {limit} or more needs two designated approvers</span>:<span className="help"> · under {limit}, one designated approver</span>}</p>
  {counting.length>0&&<ul className="approvals">{counting.map(r=><li key={r.id}>{who(r.approver_id)} approved {money(r.amount,r.currency)} to {r.payee} · {instantLabel(r.created_at)}</li>)}</ul>}
  {state.rejected&&payment.status!=="approved"&&<p className="help">Not approved by {who(state.rejected.approver_id)} on {instantLabel(state.rejected.created_at)}: {state.rejected.reason}</p>}
  {h&&<div className={h.handoff_state==="failed"?"callout":"handofline"}>
   {h.handoff_state==="sent"&&<p>Posted in the thread as {who(h.approver_id)}&apos;s message{h.handoff_message_id&&h.handoff_thread_root_id&&<> (<KylonLink href={messageUrl(h.handoff_message_id,h.handoff_thread_root_id)}>open</KylonLink>)</>}. {h.decision==="approve"?"The AP Agent takes it from here: Airwallex payments go to the Finance Agent.":"The AP Agent tells the requester."}</p>}
   {h.handoff_state==="suppressed"&&<p className="help">Preview version: the {h.decision==="approve"?"approval":"rejection"} was recorded but not posted to the thread, so nothing was paid.</p>}
   {(h.handoff_state==="pending"||h.handoff_state==="sending")&&<p className="help">Posting to the thread…</p>}
   {h.handoff_state==="failed"&&<><p>The {h.decision==="approve"?"approval":"rejection"} is recorded but did not reach the thread{h.handoff_http_status?` (${h.handoff_http_status})`:""}, so The AP Agent has not picked it up.</p>
    {me?.actor===h.approver_id?<div className="actions"><Button size="sm" disabled={retry.isPending} onClick={()=>retry.mutate()}>{retry.isPending?"Posting…":"Post it again"}</Button><span className="help">Same message, never posted twice.</span></div>:<small>{who(h.approver_id)} can post it again from this page.</small>}</>}
  </div>}
  {retry.error&&<div className="error" role="alert">{retry.error.message}</div>}
  {canDecide(me,payment,state)&&<DecisionButtons payment={payment} onDone={onRefresh}/>}
  {canDecide(me,payment,state)&&<p className="help">Approve posts your approval in this payment&apos;s thread as your message; The AP Agent then hands it to the Finance Agent, the same as tapping the card. Reject sends it back as Needs info.</p>}
 </div>;
}

function eventText(e:PaymentEvent){
 if(e.kind==="imported") return `Imported as ${e.to_status?statusLabels[e.to_status]:"recorded"}`;
 if(e.kind==="created") return `Created as ${e.to_status?statusLabels[e.to_status]:"Requested"}`;
 if(e.kind==="status") return `${e.from_status?statusLabels[e.from_status]:"?"} → ${e.to_status?statusLabels[e.to_status]:"?"}`;
 if(e.kind==="provider") return e.from_status&&e.to_status&&e.from_status!==e.to_status?`Airwallex: ${statusLabels[e.from_status]} → ${statusLabels[e.to_status]}`:"Airwallex update";
 if(e.kind==="handoff") return "Sent to Finance Agent";
 if(e.kind==="approval") return e.from_status!==e.to_status&&e.to_status?`Approval: ${statusLabels[e.to_status]}`:"Approval";
 return "Details updated";
}

export default function PaymentPage(){
 const {paymentId}=useParams<{paymentId:string}>();
 const client=useQueryClient();
 const query=useQuery({queryKey:queryKeys.payment(paymentId),queryFn:()=>readApi<Detail>(`/api/payments/${encodeURIComponent(paymentId)}`),staleTime:15000});
 const p=query.data?.payment;
 const me=useViewer().data?.viewer;
 const member=!!me?.room_member;
 function saved(d:Detail){client.setQueryData(queryKeys.payment(paymentId),d);void client.invalidateQueries({queryKey:["payments","list"]});void client.invalidateQueries({queryKey:["payments","submission"]});}
 function refresh(){void client.invalidateQueries({queryKey:["payments"]});}
 // People outside the Room can change their own request until the team starts on it.
 const requesterCanEdit=!!p&&!member&&(p.status==="requested"||p.status==="needs_info");
 return <VendorFrame internal section="payments">
  <div className="intro"><BackButton mine={!!me&&!member} fallback={{href:"/payments",label:me&&!member?"My payment requests":"Payments"}}/>
   {p?<><div className="eyebrow">{refLabel(p.ref_no)} · {categoryLabels[p.category]}</div><h1>{p.payee}</h1>{p.purpose&&<p className="muted">{p.purpose}</p>}</>:<h1>Payment request</h1>}</div>
  {query.isPending?<><div className="skeleton"/><div className="skeleton"/></>:query.error?<div className="error" role="alert">{query.error.message}</div>:p&&<>
   <section className="pheadline"><div><span className="help">Amount</span><strong>{money(p.amount,p.currency)}</strong></div><div><span className="help">Status</span><StatusBadge status={p.status}/></div><PaymentProgress status={p.status} settled={Boolean(p.settled_at)}/></section>
   {p.discrepancy&&<div className="callout danger"><strong>Airwallex mismatch</strong><p>{p.discrepancy}</p>{p.reconciled_at&&<small>Checked {instantLabel(p.reconciled_at)}</small>}</div>}
   {p.next_step&&<div className="callout"><strong>Next step</strong><p>{p.next_step}</p></div>}
   <section className="section"><h2>Request</h2><dl className="details">
    <Fact label="Requested by"><Requester p={p}/></Fact>
    <Fact label="Requested on">{longDate(p.requested_on)}</Fact>
    <Fact label="Due">{p.due_on?longDate(p.due_on):"Not set"}</Fact>
    <Fact label="Invoice">{p.invoice_number||"No invoice number"}{p.issued_on&&<span className="muted"> · dated {longDate(p.issued_on)}</span>}<InvoiceLinks p={p} member={member}/></Fact>
    {member&&<Fact label="Discussion">{p.thread_root_id?<KylonLink href={threadUrl(p.thread_root_id)}>Open the vendor-payment thread</KylonLink>:"No thread linked"}</Fact>}
    {member&&<Fact label="Vendor submission">{p.submission_id?<Link href={`/inbox/${p.submission_id}` as Route}>{p.submission_name||"Open submission"}</Link>:"None"}</Fact>}
   </dl>{(member||requesterCanEdit)&&<InvoiceUpload payment={p} onDone={refresh}/>}</section>
   <section className="section"><h2>Payment</h2><dl className="details">
    <Fact label="Paying entity">{p.paying_entity?entityLabels[p.paying_entity]:"Not set"}</Fact>
    <Fact label="Paid via">{p.rail||"Not set"}</Fact>
    <Fact label="Provider reference">{p.provider_ref||"Not recorded"}</Fact>
    <Fact label="Sent on">{p.sent_on?longDate(p.sent_on):"Not sent"}</Fact>
    <Fact label="Paid on">{p.paid_on?longDate(p.paid_on):p.status==="paid"?"Date not recorded":"Not paid"}</Fact>
    {member&&<Fact label="Note">{p.payment_note||"None"}</Fact>}
   </dl></section>
   {member&&query.data.approval&&(p.status==="awaiting_approval"||p.status==="approved"||query.data.approval.records.length>0)&&<section className="section"><h2>Approval</h2><ApprovalPanel key={p.updated_at} payment={p} state={query.data.approval} me={me} onSaved={saved} onRefresh={refresh}/></section>}
   {member&&<section className="section"><h2>Airwallex</h2><dl className="details">
    <Fact label="Transfer id">{p.airwallex_transfer_id?<code className="mono">{p.airwallex_transfer_id}</code>:"Not linked"}</Fact>
    <Fact label="Amount sent">{p.amount_sent&&p.amount_sent_currency?money(p.amount_sent,p.amount_sent_currency):"Not reconciled"}</Fact>
    <Fact label="Fee">{p.fee&&p.fee_currency?money(p.fee,p.fee_currency):"Not reconciled"}</Fact>
    <Fact label="Provider status">{p.provider_status?<>{p.provider_status}{p.provider_event_at&&<span className="muted"> · {instantLabel(p.provider_event_at)}</span>}</>:"No Airwallex event yet"}</Fact>
    <Fact label="Settled">{p.settled_at?<>{instantLabel(p.settled_at)}<span className="muted"> · {p.settled_basis}</span></>:"No settlement evidence yet"}</Fact>
    <Fact label="Last checked">{p.reconciled_at?instantLabel(p.reconciled_at):"Not checked yet"}</Fact>
    <Fact label="Record id">{<code className="mono">{p.id}</code>}</Fact>
   </dl><p className="help" style={{marginTop:16}}>Transfers the Finance Agent creates for this request carry the record id as metadata.payment_ticket_id, so Airwallex updates land here. Repeated or late Airwallex events never overwrite a newer one.</p></section>}
   {member?<section className="section"><h2>Update</h2><UpdateForm key={p.updated_at} payment={p} onSaved={saved}/></section>
   :requesterCanEdit?<section className="section"><h2>Change your request</h2><RequesterForm key={p.updated_at} payment={p} onSaved={saved}/></section>
   :me&&<section className="section"><h2>Change your request</h2><p className="help">The vendor-payment team is already working on this one, so it is locked. Message them if something changed.</p></section>}
   <section className="section"><h2>History</h2>{query.data.events.length?<ol className="history">{query.data.events.map(e=><li key={e.id}><div><strong>{eventText(e)}</strong>{e.note&&<p>{e.note}</p>}</div><small>{(e.actor_name||e.actor).split(" via ").map(n=>`@${n}`).join(" via ")} · {new Date(e.created_at).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"})}</small></li>)}</ol>:<p className="help">No changes recorded yet.</p>}</section>
  </>}
 </VendorFrame>;
}
