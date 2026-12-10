"use client";
import Link from "next/link";
import {useIsKylonShell} from "@/lib/kylon/use-is-kylon-shell";
import {useViewer} from "@/lib/payments/use-viewer";
// Colleagues open this App inside Kylon and land on the vendor form; most of them came to ask for a payment.
export function TeamBar(){
 const inKylon=useIsKylonShell();
 const me=useViewer().data?.viewer;
 if(!inKylon) return null;
 return <div className="teambar"><span>This is the form vendors fill in. Need to pay someone?</span><Link href="/payments/new">File a payment request</Link><Link href="/payments">{me&&!me.room_member?"My payment requests":"Payments"}</Link>{me?.room_member&&<Link href="/inbox">Vendor submissions</Link>}</div>;
}
