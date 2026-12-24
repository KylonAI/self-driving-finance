import Link from "next/link";
import type {ReactNode} from "react";
import {TeamBar} from "@/components/team-bar";
import {InternalNav} from "@/components/internal-nav";
type Section = "payments" | "dashboard" | "submissions" | "settings";
const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME || "Vendor Payments";
export function VendorFrame({children,internal=false,section}:{children:ReactNode;internal?:boolean;section?:Section}){
 return <main className="page"><header className="brandbar"><Link href={internal?"/payments":"/vendor"} className="brandmark"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect width="24" height="24" rx="6" fill="currentColor"/><rect x="5" y="7" width="14" height="10" rx="2" stroke="#FFFFFF" strokeWidth="1.7"/><path d="M5 10.5H19" stroke="#FFFFFF" strokeWidth="1.7"/></svg>{BRAND_NAME}</Link>{internal?<InternalNav section={section}/>:<span>Vendor payment information</span>}</header>{!internal&&<TeamBar/>}{children}</main>;
}
