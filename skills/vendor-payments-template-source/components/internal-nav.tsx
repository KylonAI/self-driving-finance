"use client";
import Link from "next/link";
import {useViewer} from "@/lib/payments/use-viewer";
// Everyone in the workspace can file and follow their own payment requests; the vendor
// submissions and the vendor form stay with the vendor-payment Room.
export function InternalNav({section}:{section?:"payments"|"dashboard"|"submissions"|"settings"}){
 const me=useViewer().data?.viewer;
 return <nav className="nav" aria-label="Vendor Payments"><Link href="/payments" aria-current={section==="payments"?"page":undefined}>{me&&!me.room_member?"My payment requests":"Payments"}</Link>{me?.room_member&&<><Link href="/dashboard" aria-current={section==="dashboard"?"page":undefined}>Dashboard</Link><Link href="/inbox" aria-current={section==="submissions"?"page":undefined}>Vendor submissions</Link><Link href="/vendor">Vendor form</Link><Link href="/settings" aria-current={section==="settings"?"page":undefined}>Settings</Link></>}</nav>;
}
