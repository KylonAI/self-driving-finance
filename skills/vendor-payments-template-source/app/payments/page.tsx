"use client";
import Link from "next/link";
import {Suspense,useEffect,useState,type FormEvent} from "react";
import type {Route} from "next";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import {useInfiniteQuery,useQueryClient} from "@tanstack/react-query";
import {VendorFrame} from "@/components/vendor-frame";
import {Button} from "@/components/ui/button";
import {KylonLink} from "@/components/kylon-link";
import {StatusBadge} from "@/components/payment-status";
import {Requester} from "@/components/person";
import {DecisionButtons,approvalLine,canDecide,postDecision} from "@/components/approval-controls";
import {useViewer} from "@/lib/payments/use-viewer";
import {queryKeys} from "@/lib/query-keys";
import {buildUrlStateHref,readUrlState} from "@/lib/url-state";
import {readApi} from "@/lib/vendor/client";
import {categories,categoryLabels,entities,entityLabels,instantLabel,listViewLabels,listViews,longDate,money,pacificShortDate,receiptLabel,refLabel,shortDate,threadUrl,type Payment,type PaymentList,type PaymentTotals,type RequesterFacet,type UsdTotals,type Viewer} from "@/lib/payments/schema";
import type {ApprovalState} from "@/lib/payments/approval-rules";

// The Latest column: the newest Airwallex receipt when there is one, otherwise the recorded dates.
function latestTitle(p:Payment) {
 if (p.provider_status) return `Airwallex ${p.provider_status} · ${instantLabel(p.provider_event_at)}`;
 if (p.paid_on) return `Paid ${longDate(p.paid_on)}`;
 return p.sent_on ? `Sent ${longDate(p.sent_on)}` : undefined;
}
type Row=Payment&{approval?:ApprovalState|null};
const totalsLabel=(rows:Row[])=>{const by=new Map<string,number>();for(const r of rows)by.set(r.currency,(by.get(r.currency)??0)+Number(r.amount??0));return [...by].map(([c,v])=>money(v.toFixed(2),c)).join(" + ");};

// Everything waiting for designated approvers, with Approve and Reject on each row and a bulk approve.
function ApprovalTable({rows,me,onChanged}:{rows:Row[];me:Viewer|undefined;onChanged:()=>void}){
 const decidable=rows.filter(r=>canDecide(me,r,r.approval));
 const [selected,setSelected]=useState<string[]>([]);
 const [confirming,setConfirming]=useState(false);
 const [progress,setProgress]=useState<{done:number;total:number;failed:string[]}|null>(null);
 const chosen=decidable.filter(r=>selected.includes(r.id));
 const toggle=(id:string)=>setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);
 async function approveChosen(){
  const batch=[...chosen];
  setConfirming(false);setProgress({done:0,total:batch.length,failed:[]});
  const failed:string[]=[];
  // One at a time: each approval is its own record and its own message in its thread.
  for(const [i,r] of batch.entries()){try{await postDecision(r,"approve",{});}catch(e){failed.push(`${refLabel(r.ref_no)}: ${e instanceof Error?e.message:"failed"}`);}setProgress({done:i+1,total:batch.length,failed:[...failed]});}
  setSelected([]);onChanged();
 }
 return <>
  {me?.approver&&decidable.length>0&&<div className="bulkbar">
   <label className="checkline"><input type="checkbox" checked={chosen.length===decidable.length} onChange={e=>setSelected(e.target.checked?decidable.map(r=>r.id):[])}/><span>Select all you can approve ({decidable.length})</span></label>
   {chosen.length>0&&(confirming?<div className="actions"><span>Approve {chosen.length} payment{chosen.length>1?"s":""}, {totalsLabel(chosen)}? Each approval is posted in its thread as your message, and The AP Agent hands it to the Finance Agent.</span><Button size="sm" onClick={()=>void approveChosen()}>Approve {chosen.length}</Button><Button size="sm" variant="ghost" onClick={()=>setConfirming(false)}>Cancel</Button></div>
    :<Button size="sm" onClick={()=>setConfirming(true)}>Approve {chosen.length} selected · {totalsLabel(chosen)}</Button>)}
   {progress&&<span className="help" role="status">Approved {progress.done-progress.failed.length} of {progress.total}{progress.failed.length?`; not approved: ${progress.failed.join("; ")}`:""}</span>}
  </div>}
  <div className="ptable atable" role="table" aria-label="Payments awaiting approval"><div className="phead" role="row"><span role="columnheader"><span className="sr-only">Select</span></span><span role="columnheader">Ref</span><span role="columnheader">Payee</span><span role="columnheader" className="num">Amount</span><span role="columnheader">Approval</span><span role="columnheader">Requested by</span><span role="columnheader">Requested</span><span role="columnheader"><span className="sr-only">Decide</span></span></div>
  {rows.map(r=>{const mine=canDecide(me,r,r.approval);return <div key={r.id} className="prow" role="row">
   <span role="cell">{mine&&<input type="checkbox" aria-label={`Select ${refLabel(r.ref_no)}`} checked={selected.includes(r.id)} onChange={()=>toggle(r.id)}/>}</span>
   <span role="cell" className="pref">{refLabel(r.ref_no)}</span>
   <span role="cell" className="ppayee"><Link href={`/payments/${r.id}` as Route}>{r.payee}</Link>{r.purpose&&<small>{r.purpose}</small>}</span>
   <span role="cell" className="num pamount">{money(r.amount,r.currency)}</span>
   <span role="cell" className="papproval">{approvalLine(r.approval,true)}{r.thread_root_id&&<> · <KylonLink href={threadUrl(r.thread_root_id)}>Thread</KylonLink></>}</span>
   <span role="cell" className="pwho"><Requester p={r} compact/></span>
   <span role="cell" className="pdate" title={longDate(r.requested_on)}><span className="mlabel">Requested </span>{shortDate(r.requested_on)}</span>
   <span role="cell" className="pdecide">{mine?<DecisionButtons payment={r} onDone={onChanged} compact/>:r.approval?.approved_by.includes(me?.actor??"")?<span className="help">You approved</span>:null}</span>
  </div>;})}</div>
 </>;
}

// Narrow the list by who asked, category and paying company. Each choice is kept in the URL.
function FilterBar({who,category,entity,requesters,go}:{who:string;category:string;entity:string;requesters:RequesterFacet[];go:(patch:Record<string,string|null>)=>void}){
 const any=!!(who||category||entity);
 return <div className="filters" role="group" aria-label="Filters">
  <select className="control" aria-label="Requested by" value={who} onChange={e=>go({who:e.target.value||null})}><option value="">Anyone</option>{requesters.map(r=><option key={r.id??"none"} value={r.id??"none"}>{r.id?`@${r.name||"Member"}`:"Not recorded"} ({r.n})</option>)}</select>
  <select className="control" aria-label="Category" value={category} onChange={e=>go({category:e.target.value||null})}><option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{categoryLabels[c]}</option>)}</select>
  <select className="control" aria-label="Paying company" value={entity} onChange={e=>go({entity:e.target.value||null})}><option value="">Both companies</option>{entities.map(c=><option key={c} value={c}>{entityLabels[c]}</option>)}<option value="none">Company not set</option></select>
  {any&&<Button type="button" variant="ghost" onClick={()=>go({who:null,category:null,entity:null})}>Clear filters</Button>}
 </div>;
}

// Paid and still open as one USD figure; the hover shows what was converted and at which rate.
function usdFigure(u:UsdTotals,key:"paid"|"open"){return `${u.converted.length?"≈ ":""}${money(u[key],"USD")}`;}
function usdNote(u:UsdTotals,totals:PaymentTotals[],key:"paid"|"open"){
 const parts=totals.filter(t=>t.currency!=="USD"&&Number(t[key])>0).map(t=>money(t[key],t.currency));
 const rate=u.rate_source==="ecb"?`ECB rates of ${u.rate_date}`:"fixed approximate rates (live rates unavailable)";
 const missing=u.unconverted.length?` Not included: ${u.unconverted.join(", ")}.`:"";
 return parts.length?`Includes ${parts.join(" and ")} converted at ${rate}.${missing}`:missing.trim()||undefined;
}

function Payments(){
 const params=useSearchParams();const router=useRouter();const path=usePathname();
 const view=readUrlState(params.toString(),"view",listViews,"all");
 const q=(params.get("q")||"").slice(0,100);
 // Filters live in the URL like the tab and search: who asked, category, paying company.
 const who=params.get("who")||"";const category=params.get("category")||"";const entity=params.get("entity")||"";
 const filters=new URLSearchParams(Object.entries({who,category,entity}).filter(([,v])=>v)).toString();
 const [search,setSearch]=useState(q);
 useEffect(()=>setSearch(q),[q]);
 const go=(patch:Record<string,string|null>)=>router.replace(buildUrlStateHref({pathname:path,search:params.toString(),hash:window.location.hash},patch) as Route);
 const query=useInfiniteQuery({queryKey:queryKeys.payments(view,q,filters),initialPageParam:"0",
  queryFn:({pageParam})=>readApi<PaymentList>(`/api/payments?${new URLSearchParams({view,q,cursor:pageParam,...Object.fromEntries(new URLSearchParams(filters))})}`),
  getNextPageParam:last=>last.next_cursor??undefined,staleTime:15000});
 const first=query.data?.pages[0];
 // Outside the vendor-payment Room the list only holds the viewer's own requests.
 const me=useViewer().data?.viewer;
 const mine=me?!me.room_member:false;
 const rows=query.data?.pages.flatMap(p=>p.payments)??[];
 const client=useQueryClient();
 const changed=()=>{void client.invalidateQueries({queryKey:["payments"]});};
 const waiting=first?.counts.approval??0;
 function submit(event:FormEvent){event.preventDefault();go({q:search.trim()||null});}
 return <VendorFrame internal section="payments">
  <div className="intro"><div className="eyebrow">{mine?"Your requests":"Internal"}</div><h1>{mine?"My payment requests":"Payments"}</h1><p className="muted">{mine?"Payments you asked for and where they stand. The vendor-payment team checks each request and arranges the payment; nothing here sends money.":"Every payment the team has asked for and where it stands. This page tracks requests. It never sends money; transfers still go through the Finance Agent and the required approvals."}</p><Link className="buttonlink" href="/payments/new">New payment request</Link></div>
  {me?.approver&&waiting>0&&view!=="approval"&&<div className="approvalbanner"><strong>{waiting} payment{waiting>1?"s":""} waiting for approval</strong><Link href={buildUrlStateHref({pathname:path,search:params.toString()},{view:"approval"}) as Route} replace>Review and approve</Link></div>}
  {first&&first.usd_totals&&<div className="summary" aria-label="Totals"><div title={usdNote(first.usd_totals,first.totals,"paid")}><span>Paid</span><strong>{usdFigure(first.usd_totals,"paid")}</strong></div><div title={usdNote(first.usd_totals,first.totals,"open")}><span>Still open</span><strong>{usdFigure(first.usd_totals,"open")}</strong></div><div><span>Open requests</span><strong>{first.counts.open}</strong></div></div>}
  <div className="toolbar"><nav className="tabs" aria-label="Filter by status">{listViews.filter(v=>v==="mismatch"?view==="mismatch"||(first?.counts.mismatch??0)>0:v==="approval"?!!me?.room_member&&(me.approver||view==="approval"||waiting>0):true).map(v=><Link key={v} href={buildUrlStateHref({pathname:path,search:params.toString()},{view:v==="all"?null:v}) as Route} aria-current={v===view?"page":undefined} replace>{listViewLabels[v]}{first&&<span className="count">{first.counts[v]}</span>}</Link>)}</nav>
   {me?.room_member&&<FilterBar who={who} category={category} entity={entity} requesters={first?.facets?.requesters??[]} go={go}/>}
   <form className="search" onSubmit={submit} role="search"><input type="search" aria-label="Search payments" placeholder="Search payee, invoice, reference" value={search} maxLength={100} onChange={e=>setSearch(e.target.value)}/><Button type="submit" variant="outline">Search</Button>{q&&<Button type="button" variant="ghost" onClick={()=>go({q:null})}>Clear</Button>}</form></div>
  {query.isPending?<div aria-label="Loading payments">{[0,1,2,3].map(i=><div key={i} className="skeleton rowskeleton"/>)}</div>
  :query.error?<div className="error" role="alert">{query.error.message}</div>
  :<>{rows.length===0?<p className="empty">{q?`No payments match “${q}”.`:view==="mismatch"?"No mismatches with Airwallex.":view==="approval"?"Nothing is waiting for approval.":mine?"You have not asked for any payments yet.":"No payment requests here yet."}</p>:
   view==="approval"?<ApprovalTable rows={rows} me={me} onChanged={changed}/>:
   <div className="ptable" role="table" aria-label="Payment requests"><div className="phead" role="row"><span role="columnheader">Ref</span><span role="columnheader">Payee</span><span role="columnheader" className="num">Amount</span><span role="columnheader">Status</span><span role="columnheader">Requested by</span><span role="columnheader">Requested</span><span role="columnheader">Latest</span><span role="columnheader"><span className="sr-only">Thread</span></span></div>
   {rows.map(p=><div key={p.id} className="prow" role="row">
    <span role="cell" className="pref">{refLabel(p.ref_no)}</span>
    <span role="cell" className="ppayee"><Link href={`/payments/${p.id}` as Route}>{p.payee}</Link>{p.discrepancy&&<span className="flag" title={p.discrepancy}>Mismatch</span>}{p.purpose&&<small>{p.purpose}</small>}</span>
    <span role="cell" className="num pamount">{money(p.amount,p.currency)}</span>
    <span role="cell"><StatusBadge status={p.status} title={p.next_step}/></span>
    <span role="cell" className="pwho"><Requester p={p} compact/></span>
    <span role="cell" className="pdate" title={longDate(p.requested_on)}><span className="mlabel">Requested </span>{shortDate(p.requested_on)}</span>
    <span role="cell" className="pdate platest" title={latestTitle(p)}>{p.provider_status?<><span className="mlabel">Airwallex </span>{receiptLabel(p.provider_status)} {pacificShortDate(p.provider_event_at)}</>:p.paid_on?<><span className="mlabel">Paid </span>{shortDate(p.paid_on)}</>:p.sent_on?<span className="muted">sent {shortDate(p.sent_on)}</span>:""}</span>
    <span role="cell" className="pthread">{p.thread_root_id&&<KylonLink href={threadUrl(p.thread_root_id)}>Thread</KylonLink>}</span>
   </div>)}</div>}
   {query.hasNextPage&&<Button variant="outline" onClick={()=>query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage?"Loading…":"Load more"}</Button>}</>}
  <p className="help footnote">Latest shows the newest Airwallex receipt for a transfer; card and PayPal payments show their recorded dates. Dates are Pacific calendar dates. Bank details never appear here.</p>
 </VendorFrame>;
}
export default function Page(){return <Suspense fallback={<VendorFrame internal section="payments"><div className="skeleton"/></VendorFrame>}><Payments/></Suspense>}
