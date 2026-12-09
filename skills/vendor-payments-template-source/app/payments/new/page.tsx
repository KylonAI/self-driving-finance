"use client";
import Link from "next/link";
import type {Route} from "next";
import {Suspense,useEffect,useState,type FormEvent} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {VendorFrame} from "@/components/vendor-frame";
import {BackButton} from "@/components/back-button";
import {Button} from "@/components/ui/button";
import {queryKeys} from "@/lib/query-keys";
import {readApi} from "@/lib/vendor/client";
import {useViewer} from "@/lib/payments/use-viewer";
import {categories,categoryLabels,entities,entityLabels,refLabel} from "@/lib/payments/schema";
import type {Submission} from "@/lib/vendor/schema";

const blank={payee:"",purpose:"",category:"other",amount:"",currency:"USD",due_on:"",issued_on:"",invoice_number:"",paying_entity:"",thread_root_id:"",next_step:""};
type Form=typeof blank;

function NewPayment(){
 const params=useSearchParams();const router=useRouter();const client=useQueryClient();
 const raw=params.get("submission")||"";
 const submissionId=/^[0-9a-f-]{36}$/.test(raw)?raw:"";
 const [form,setForm]=useState<Form>(blank);
 const [invoice,setInvoice]=useState<File|null>(null);
 const [saved,setSaved]=useState<{id:string;ref:number;error:string}|null>(null);
 const me=useViewer().data?.viewer;
 const member=!!me?.room_member;
 const set=(k:keyof Form)=>(e:{target:{value:string}})=>setForm(f=>({...f,[k]:e.target.value}));
 // Prefill from the vendor's own submission; bank details are never copied into the request.
 const source=useQuery({queryKey:queryKeys.submission(submissionId),enabled:!!submissionId,queryFn:()=>readApi<{submission:Submission}>(`/api/inbox/${encodeURIComponent(submissionId)}`),staleTime:30000});
 const s=source.data?.submission;
 useEffect(()=>{if(s)setForm(f=>({...f,payee:f.payee||s.legal_name,purpose:f.purpose||s.service_description||"",amount:f.amount||s.amount||"",currency:s.currency||f.currency,invoice_number:f.invoice_number||s.invoice_number||""}));},[s]);
 // The invoice goes up right after the request is saved; if only the upload fails, the request still exists.
 const mutation=useMutation({mutationFn:async(body:Record<string,unknown>)=>{
   const created=await readApi<{record_id:string;payment:{ref_no:number}}>("/api/payments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   if(!invoice) return {created,uploadError:null};
   const file=new FormData();file.set("invoice",invoice);
   try{await readApi(`/api/payments/${encodeURIComponent(created.record_id)}/invoice`,{method:"POST",body:file});return {created,uploadError:null};}
   catch(error){return {created,uploadError:error instanceof Error?error.message:"The invoice could not be uploaded."};}},
  onSuccess:({created,uploadError})=>{void client.invalidateQueries({queryKey:["payments"]});if(uploadError){setSaved({id:created.record_id,ref:created.payment.ref_no,error:uploadError});return;}router.push(`/payments/${created.record_id}` as Route);}});
 function submit(e:FormEvent){e.preventDefault();if(mutation.isPending||saved)return;const body:Record<string,unknown>=Object.fromEntries(Object.entries(form).filter(([,v])=>v.trim()!=="").map(([k,v])=>[k,v.trim()]));if(submissionId)body.submission_id=submissionId;mutation.mutate(body);}
 return <VendorFrame internal section="payments">
  <div className="intro"><BackButton mine={!!me&&!member} fallback={{href:"/payments",label:me&&!member?"My payment requests":"Payments"}}/><h1>New payment request</h1><p className="muted">{member?"Record what needs paying so everyone can see where it stands. Creating a request does not approve or send money; The Finance Agent prepares the payment and the required approvers confirm it.":"Tell the vendor-payment team what needs paying. They check it and arrange the payment, and you can follow it here. Filing a request does not approve or send money."}</p></div>
  {submissionId&&<p className="private">{source.isPending?"Loading the vendor submission…":s?<>Prefilled from <Link href={`/inbox/${submissionId}` as Route}>{s.legal_name}</Link>&apos;s submission. Check the amount against the invoice.</>:"The vendor submission could not be loaded; fill the request in by hand."}</p>}
  <form onSubmit={submit}><section className="section"><div className="formgrid">
   <label className="field">Payee *<input className="control" required maxLength={300} value={form.payee} onChange={set("payee")} placeholder="Legal name on the invoice"/></label>
   <label className="field">Category<select className="control" value={form.category} onChange={set("category")}>{categories.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}</select></label>
   <label className="field full">What it is for<input className="control" maxLength={1000} value={form.purpose} onChange={set("purpose")} placeholder="e.g. Sponsored video, invoice INV-12"/></label>
   <label className="field">Amount<input className="control" inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="e.g. 2500.00"/></label>
   <label className="field">Currency *<input className="control" required maxLength={3} value={form.currency} onChange={e=>setForm(f=>({...f,currency:e.target.value.toUpperCase()}))}/></label>
   <label className="field">Due date<input className="control" type="date" value={form.due_on} onChange={set("due_on")}/></label>
   <label className="field">Invoice number<input className="control" maxLength={160} value={form.invoice_number} onChange={set("invoice_number")}/></label>
   <label className="field">Invoice date<input className="control" type="date" value={form.issued_on} onChange={set("issued_on")}/></label>
   <label className="field">Paying company<select className="control" value={form.paying_entity} onChange={set("paying_entity")}><option value="">Not sure</option>{entities.map(e=><option key={e} value={e}>{entityLabels[e]}</option>)}</select></label>
   <label className="field full">Invoice<input className="control" type="file" accept="application/pdf,image/png,image/jpeg" onChange={e=>setInvoice(e.target.files?.[0]??null)}/><span className="help">PDF, PNG or JPEG, up to 3 MB. No ID documents or tax forms.{submissionId?" The vendor's own invoice stays on their submission.":""}</span></label>
   {member&&<label className="field">Thread<input className="control" value={form.thread_root_id} onChange={set("thread_root_id")} placeholder="Link to the vendor-payment thread"/></label>}
   <label className="field full">{member?"Next step":"Anything the team should know"}<textarea className="control area" maxLength={2000} value={form.next_step} onChange={set("next_step")} placeholder={member?"What is missing or who needs to act. No bank account numbers.":"Deadlines, contacts, context. No bank account numbers."}/></label>
  </div></section>
  {mutation.error&&<div className="error" role="alert">{mutation.error.message}</div>}
  {saved&&<div className="error" role="alert">{refLabel(saved.ref)} was saved, but the invoice did not upload: {saved.error} <Link href={`/payments/${saved.id}` as Route}>Open the request</Link> to attach it.</div>}
  <div className="actions"><Button type="submit" disabled={mutation.isPending||!!saved}>{mutation.isPending?"Saving…":"Create request"}</Button><span className="help">You are recorded as the requester.</span></div></form>
 </VendorFrame>;
}
export default function Page(){return <Suspense fallback={<VendorFrame internal section="payments"><div className="skeleton"/></VendorFrame>}><NewPayment/></Suspense>}
