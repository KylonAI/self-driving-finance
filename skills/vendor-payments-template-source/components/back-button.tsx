"use client";
import Link from "next/link";
import type {Route} from "next";
import {Suspense,useEffect,useState} from "react";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import {pageName,previousVisit} from "@/lib/nav-trail";

type Fallback={href:string;label:string};
function ParentLink({fallback}:{fallback:Fallback}){
 return <Link className="backbutton" href={fallback.href as Route}><span aria-hidden="true">←</span> {fallback.label}</Link>;
}
function TrailBack({fallback,mine}:{fallback:Fallback;mine:boolean}){
 const router=useRouter();const path=usePathname();const params=useSearchParams();
 const query=params.toString();
 const [previous,setPrevious]=useState<string|null>(null);
 useEffect(()=>{setPrevious(previousVisit(query?`${path}?${query}`:path));},[path,query]);
 if(!previous) return <ParentLink fallback={fallback}/>;
 return <button type="button" className="backbutton" onClick={()=>router.back()}><span aria-hidden="true">←</span> {pageName(previous,mine)}</button>;
}
// Back returns to the App page you came from, as you left it (tab, search, scroll). Opened
// straight from a link, with nothing to go back to, it goes to the parent page instead.
export function BackButton({fallback,mine=false}:{fallback:Fallback;mine?:boolean}){
 return <Suspense fallback={<ParentLink fallback={fallback}/>}><TrailBack fallback={fallback} mine={mine}/></Suspense>;
}
