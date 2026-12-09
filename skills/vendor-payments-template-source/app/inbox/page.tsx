"use client";
import Link from "next/link";
import {Suspense} from "react";
import type {Route} from "next";
import {useRouter,usePathname,useSearchParams} from "next/navigation";
import {useInfiniteQuery} from "@tanstack/react-query";
import {VendorFrame} from "@/components/vendor-frame";
import {Button} from "@/components/ui/button";
import {queryKeys} from "@/lib/query-keys";
import {buildUrlStateHref} from "@/lib/url-state";
import {statusLabels,methodLabels,type Submission} from "@/lib/vendor/schema";
import {readApi} from "@/lib/vendor/client";
function Inbox(){const params=useSearchParams();const router=useRouter();const path=usePathname();const raw=params.get('status')||'';const status=Object.hasOwn(statusLabels,raw)?raw:'';
 const query=useInfiniteQuery({queryKey:queryKeys.inbox(status),initialPageParam:'',queryFn:({pageParam})=>readApi<{submissions:Submission[];next_cursor:string|null}>(`/api/inbox?${new URLSearchParams({status,cursor:pageParam})}`),getNextPageParam:last=>last.next_cursor??undefined,staleTime:30000});
 return <VendorFrame internal section="submissions"><div className="intro"><div className="eyebrow">Internal review</div><h1>Vendor submissions</h1><p className="muted">What vendors sent through the public form. Verifying details here is not payment approval and never sends money; to pay a vendor, open the submission and create a payment request.</p></div><p className="private">Restricted to current vendor-payment Room members. Bank details are shown only in the protected detail view.</p><label className="field" style={{maxWidth:320}}>Verification status<select className="control" value={status} onChange={e=>router.replace(buildUrlStateHref({pathname:path,search:params.toString(),hash:window.location.hash},{status:e.target.value||null}) as Route)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{query.isPending?<div aria-label="Loading submissions"><div className="skeleton"/><div className="skeleton"/></div>:query.error?<div className="error" role="alert">{query.error.message}</div>:<><div className="list">{query.data?.pages.flatMap(p=>p.submissions).map(s=><Link key={s.id} className="listrow" href={`/inbox/${s.id}`}><div><strong>{s.legal_name}</strong><small>{s.contact_email}<br/>{methodLabels[s.payment_method]}{s.invoice_name?' · Invoice attached':''}</small></div><div><span className="badge">{statusLabels[s.status]}</span><br/><small>{s.amount?`${s.currency} ${s.amount}`:s.currency}</small></div></Link>)}</div>{query.data?.pages[0].submissions.length===0&&<p style={{marginTop:32}}>No submissions yet{status?' for this status':''}.</p>}{query.hasNextPage&&<Button variant="outline" onClick={()=>query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage?'Loading…':'Load more'}</Button>}</>}</VendorFrame>}

export default function Page(){return <Suspense fallback={<VendorFrame internal section="submissions"><div className="skeleton"/></VendorFrame>}><Inbox/></Suspense>}
