"use client";
import Link from "next/link";
import type {Route} from "next";
import {useQuery} from "@tanstack/react-query";
import {VendorFrame} from "@/components/vendor-frame";
import {queryKeys} from "@/lib/query-keys";
import {readApi} from "@/lib/vendor/client";
import {longDate,money,refLabel} from "@/lib/payments/schema";
import type {Dashboard,Duplicate,MonthPaid} from "@/lib/payments/dashboard-rules";

const usd=(value:number)=>money(String(Math.round(value)),"USD");
const monthLabel=(month:string)=>new Intl.DateTimeFormat("en-US",{month:"short",year:"2-digit",timeZone:"UTC"}).format(new Date(`${month}-01T00:00:00Z`));
const paymentLink=(id:string)=>`/payments/${id}` as Route;

export default function DashboardPage(){
 const query=useQuery({queryKey:queryKeys.dashboard(),queryFn:()=>readApi<Dashboard>("/api/dashboard")});
 return <VendorFrame internal section="dashboard">
  <div className="intro"><div className="eyebrow">Internal</div><h1>Dashboard</h1><p className="muted">Read live from the payment requests in this App.</p></div>
  {query.isPending?<div className="skeleton"/>:query.error?<div className="error" role="alert">{query.error.message}</div>:<Figures d={query.data}/>}
 </VendorFrame>;
}

function Figures({d}:{d:Dashboard}){
 const thisMonth=d.months[d.months.length-1];
 return <>
  <div className="summary" aria-label="Totals">
   <div><span>Paid this month</span><strong>{usd(thisMonth.usd)}</strong></div>
   <div><span>Waiting for approval</span><strong>{d.waiting.count?`${usd(d.waiting.usd)} (${d.waiting.count})`:"None"}</strong></div>
   <div><span>Duplicates stopped</span><strong>{d.stopped}</strong></div>
  </div>
  <section className="section"><h2>Paid by month</h2><MonthBars months={d.months}/></section>
  <div className="dashgrid">
   <section className="section"><h2>Waiting for approval</h2>{d.waiting.oldest.length?<ul className="dashlist">{d.waiting.oldest.map(p=><li key={p.id}><span><Link href={paymentLink(p.id)}>{p.payee}</Link><small>{refLabel(p.ref_no)}, asked {longDate(p.requested_on)}</small></span><b>{money(p.amount,p.currency)}</b></li>)}</ul>:<p className="empty">Nothing is waiting.</p>}
    {d.waiting.count>0&&<Link href={"/payments?view=approval" as Route}>See all waiting</Link>}</section>
   <section className="section"><h2>Top payees, last 12 months</h2>{d.top_payees.length?<ul className="dashlist">{d.top_payees.map(p=><li key={p.payee}><span>{p.payee}<small>{p.payments} payment{p.payments===1?"":"s"}</small></span><b>{usd(p.usd)}</b></li>)}</ul>:<p className="empty">No payments yet.</p>}</section>
  </div>
  <section className="section"><h2>Possible duplicates</h2>
   {d.duplicates.length?<ul className="dashlist">{d.duplicates.map(x=><li key={`${x.id}:${x.other_id}`}><span><Link href={paymentLink(x.id)}>{refLabel(x.ref_no)} {x.payee}</Link><small>{reason(x)} <Link href={paymentLink(x.other_id)}>{refLabel(x.other_ref_no)}</Link></small></span><b>{x.state==="paid_twice"?"Both paid":money(x.amount,x.currency)}</b></li>)}</ul>:<p className="empty">None found.</p>}
   <p className="help">Two requests match when payee and invoice number are the same or, without an invoice number, payee and amount are the same within 45 days. One counts as stopped when either of the two was closed without a payment.</p></section>
  {(d.converted||d.unconverted.length>0)&&<p className="help footnote">USD figures use {d.rate_source==="ecb"?`ECB rates of ${longDate(d.rate_date)}`:"fixed approximate rates (live rates unavailable)"}.{d.unconverted.length>0&&` Not included: ${d.unconverted.join(", ")}.`}</p>}
 </>;
}
const reason=(x:Duplicate)=>x.match==="invoice"?"Same invoice number as":"Same amount as";

function MonthBars({months}:{months:MonthPaid[]}){
 const most=Math.max(...months.map(m=>m.usd));
 return <ol className="monthbars">{months.map(m=><li key={m.month}><b>{m.usd?usd(m.usd):"0"}</b><i aria-hidden="true" style={{height:most?Math.max(2,Math.round(m.usd/most*140)):2}}/><span>{monthLabel(m.month)}</span></li>)}</ol>;
}
