// What the dashboard shows, worked out from the payment requests. Pure functions.
export type DuplicateState = "to_check" | "stopped" | "paid_twice";
export interface Duplicate { id: string; ref_no: number; payee: string; amount: string | null; currency: string; other_id: string; other_ref_no: number; match: "invoice" | "amount"; state: DuplicateState }
export interface MonthPaid { month: string; usd: number }
export interface PayeePaid { payee: string; usd: number; payments: number }
export interface Dashboard {
 months: MonthPaid[];
 waiting: { count: number; usd: number; oldest: { id: string; ref_no: number; payee: string; amount: string | null; currency: string; requested_on: string }[] };
 top_payees: PayeePaid[]; duplicates: Duplicate[]; stopped: number;
 unconverted: string[]; converted: boolean; rate_date: string; rate_source: "ecb" | "fixed";
}
export type ToUsd = (amount: string, currency: string) => number | null;
export type PaidRow = { month: string; payee: string; currency: string; amount: string; payments: number };

// The `count` calendar months up to and including `today`'s, oldest first.
export function lastMonths(today: string, count: number): string[] {
 const [year, month] = today.split("-").map(Number);
 return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - count + i, 1)).toISOString().slice(0, 7));
}

export function paidByMonth(rows: PaidRow[], months: string[], toUsd: ToUsd): MonthPaid[] {
 const sums = new Map(months.map(m => [m, 0]));
 for (const r of rows) if (sums.has(r.month)) sums.set(r.month, sums.get(r.month)! + (toUsd(r.amount, r.currency) ?? 0));
 return months.map(month => ({ month, usd: sums.get(month)! }));
}

export function topPayees(rows: PaidRow[], toUsd: ToUsd, limit: number): PayeePaid[] {
 const by = new Map<string, PayeePaid>();
 for (const r of rows) {
  const usd = toUsd(r.amount, r.currency);
  if (usd === null) continue;
  const key = r.payee.trim().toLowerCase();
  const entry = by.get(key) ?? { payee: r.payee.trim(), usd: 0, payments: 0 };
  entry.usd += usd; entry.payments += r.payments;
  by.set(key, entry);
 }
 return [...by.values()].sort((a, b) => b.usd - a.usd).slice(0, limit);
}

// Two matching requests: one closed means the second payment was stopped; both paid means money
// may have gone out twice; two closed ones need nobody.
export function duplicateState(a: string, b: string): DuplicateState | null {
 if (a === "closed" && b === "closed") return null;
 if (a === "closed" || b === "closed") return "stopped";
 return a === "paid" && b === "paid" ? "paid_twice" : "to_check";
}
