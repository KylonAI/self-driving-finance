"use client";
// The pages this tab visited inside the App during this page load, so Back can return to
// where you came from (with its filters and search) instead of a fixed parent page.
// Only visits from the current load count: Back uses in-App history, which a fresh load
// (a pasted link, a reload) does not have.
const KEY = "vp:trail";
const MAX = 30;
const LOAD = Math.random().toString(36).slice(2);
type Entry = { u: string; l: string };
function read(): Entry[] {
 try {
  const v = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  return Array.isArray(v) ? v.filter((e): e is Entry => !!e && typeof e.u === "string" && e.l === LOAD) : [];
 } catch { return []; }
}
function write(trail: Entry[]) { try { sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-MAX))); } catch { /* private mode: Back falls back to the parent page */ } }
const pathOf = (url: string) => url.split("?")[0];
// Opening another page adds to the trail; going back pops it; changing a tab or search on
// the same page replaces the last entry (the App does those with history.replace).
export function recordVisit(url: string) {
 const trail = read();
 const last = trail[trail.length - 1];
 if (last?.u === url) return;
 if (trail.length >= 2 && trail[trail.length - 2].u === url) { write(trail.slice(0, -1)); return; }
 if (last && pathOf(last.u) === pathOf(url)) { write([...trail.slice(0, -1), { u: url, l: LOAD }]); return; }
 write([...trail, { u: url, l: LOAD }]);
}
// Where Back goes from the current page, when this load came from another App page. The
// current page may not be recorded yet when this runs; then the last entry is where we came from.
export function previousVisit(current: string): string | null {
 const trail = read();
 const last = trail[trail.length - 1];
 if (!last) return null;
 if (last.u === current) return trail.length >= 2 ? trail[trail.length - 2].u : null;
 if (pathOf(last.u) === pathOf(current)) return trail.length >= 2 ? trail[trail.length - 2].u : null;
 return last.u;
}
const VIEW_NAMES: Record<string, string> = { open: "Open payments", approval: "Awaiting approval", paid: "Paid payments", closed: "Closed payments", mismatch: "Mismatches" };
// A short name for a page, shown on the Back button.
export function pageName(url: string, mine: boolean) {
 const [path, query = ""] = url.split("?");
 const params = new URLSearchParams(query);
 if (path === "/payments") {
  if (params.get("q")) return "Search results";
  const view = params.get("view");
  return view && VIEW_NAMES[view] ? VIEW_NAMES[view] : mine ? "My payment requests" : "Payments";
 }
 if (path === "/payments/new") return "New payment request";
 if (path.startsWith("/payments/")) return "Payment request";
 if (path === "/inbox") return "Vendor submissions";
 if (path.startsWith("/inbox/")) return "Vendor submission";
 if (path === "/vendor") return "Vendor form";
 return "Back";
}
