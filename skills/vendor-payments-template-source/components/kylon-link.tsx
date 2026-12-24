"use client";
import type {ReactNode} from "react";
import {openKylonUrl} from "@/lib/kylon/bridge";
import {useViewer} from "@/lib/payments/use-viewer";
import type {KylonHref} from "@/lib/payments/schema";
// Kylon pages (threads, files, members): inside Kylon the shell opens them; in a browser they open in a new tab.
export function KylonLink({href:to,children,className,title}:{href:KylonHref;children:ReactNode;className?:string;title?:string}){
 const place=useViewer().data?.place;
 if(!place)return <span className={className} title={title}>{children}</span>;
 const href=to(place);
 return <a href={href} className={className} title={title} target="_blank" rel="noreferrer" onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey)return;if(openKylonUrl(href,"_self"))event.preventDefault();}}>{children}</a>;
}
