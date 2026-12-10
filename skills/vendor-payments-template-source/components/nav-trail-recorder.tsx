"use client";
import {useEffect} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {recordVisit} from "@/lib/nav-trail";
// Records every App page this tab shows, for the Back button.
export function NavTrailRecorder(){
 const path=usePathname();const params=useSearchParams();
 const query=params.toString();
 useEffect(()=>{recordVisit(query?`${path}?${query}`:path);},[path,query]);
 return null;
}
