import { redirect } from "next/navigation";

// The App opens on the payments list. The vendor form is a rarely used fallback at /vendor.
export default function Page() {
  redirect("/payments");
}
