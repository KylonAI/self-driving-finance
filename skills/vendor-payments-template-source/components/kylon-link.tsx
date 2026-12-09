"use client";
import type {ReactNode} from "react";
import {openKylonUrl} from "@/lib/kylon/bridge";
// Kylon pages (threads, files, members): inside Kylon the shell opens them; in a browser they open in a new tab.
export function KylonLink({href,children,className,title}:{href:string;children:ReactNode;className?:string;title?:string}){
 return <a href={href} className={className} title={title} target="_blank" rel="noreferrer" onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey)return;if(openKylonUrl(href,"_self"))event.preventDefault();}}>{children}</a>;
}
