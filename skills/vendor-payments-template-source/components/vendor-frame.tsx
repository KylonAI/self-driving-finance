import type {ReactNode} from "react";
import {TeamBar} from "@/components/team-bar";
import {InternalNav} from "@/components/internal-nav";
type Section = "payments" | "submissions";
export function VendorFrame({children,internal=false,section}:{children:ReactNode;internal?:boolean;section?:Section}){
 return <main className="page"><header className="brandbar"><img src="/kylon-logo.svg" alt="Kylon" width="96" height="34"/>{internal?<InternalNav section={section}/>:<span>Vendor payment information</span>}</header>{!internal&&<TeamBar/>}{children}</main>;
}
