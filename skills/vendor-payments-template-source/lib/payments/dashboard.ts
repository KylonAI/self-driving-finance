import "server-only";
import { queryRows } from "@/lib/db";
import { usdConverter } from "@/lib/payments/fx";
import { todayPacific } from "@/lib/payments/server";
import { duplicateState, lastMonths, paidByMonth, topPayees, type Dashboard, type Duplicate, type PaidRow } from "@/lib/payments/dashboard-rules";

const INVOICE = (row: string) => `NULLIF(upper(regexp_replace(COALESCE(${row}.invoice_number,''),'[^A-Za-z0-9]','','g')),'')`;

export async function dashboard(): Promise<Dashboard> {
 const months = lastMonths(todayPacific(), 12);
 const [paid, waiting, oldest, pairs, fx] = await Promise.all([
  queryRows(`SELECT to_char(paid_on,'YYYY-MM') AS month, payee, currency, sum(amount)::text AS amount, count(*)::int AS payments
   FROM payment_requests WHERE status = 'paid' AND amount IS NOT NULL AND paid_on >= ?::date GROUP BY 1,2,3`, [`${months[0]}-01`]),
  queryRows(`SELECT currency, COALESCE(sum(amount),0)::text AS amount, count(*)::int AS n FROM payment_requests WHERE status = 'awaiting_approval' GROUP BY 1`),
  queryRows(`SELECT id, ref_no, payee, amount::text AS amount, currency, requested_on::text AS requested_on
   FROM payment_requests WHERE status = 'awaiting_approval' ORDER BY requested_on, ref_no LIMIT 10`),
  // The later request of each pair is the one to look at.
  queryRows(`SELECT p.id, p.ref_no, p.payee, p.amount::text AS amount, p.currency, p.status, q.id AS other_id, q.ref_no AS other_ref_no, q.status AS other_status,
    (${INVOICE("p")} IS NOT NULL AND ${INVOICE("q")} IS NOT NULL) AS by_invoice
   FROM payment_requests p JOIN payment_requests q ON q.ref_no < p.ref_no AND lower(btrim(q.payee)) = lower(btrim(p.payee))
    AND (${INVOICE("p")} = ${INVOICE("q")}
     OR ((${INVOICE("p")} IS NULL OR ${INVOICE("q")} IS NULL) AND p.amount = q.amount AND p.currency = q.currency AND abs(p.requested_on - q.requested_on) <= 45))
   WHERE NOT (p.status = 'closed' AND q.status = 'closed') ORDER BY p.ref_no DESC, q.ref_no DESC LIMIT 200`),
  usdConverter(),
 ]);
 const paidRows = paid as unknown as PaidRow[];
 const duplicates = pairs.map(r => ({ id: r.id, ref_no: Number(r.ref_no), payee: r.payee, amount: r.amount, currency: r.currency, other_id: r.other_id, other_ref_no: Number(r.other_ref_no),
  match: r.by_invoice ? "invoice" : "amount", state: duplicateState(String(r.status), String(r.other_status)) }) as Duplicate);
 const currencies = [...new Set([...paidRows, ...waiting].map(r => String(r.currency)))];
 return {
  months: paidByMonth(paidRows, months.slice(-6), fx.toUsd),
  waiting: {
   count: waiting.reduce((n, w) => n + Number(w.n), 0),
   usd: waiting.reduce((sum, w) => sum + (fx.toUsd(String(w.amount), String(w.currency)) ?? 0), 0),
   oldest: oldest.map(r => ({ ...r, ref_no: Number(r.ref_no) })) as Dashboard["waiting"]["oldest"],
  },
  top_payees: topPayees(paidRows, fx.toUsd, 5),
  duplicates: duplicates.filter(d => d.state !== "stopped"),
  stopped: new Set(duplicates.filter(d => d.state === "stopped").map(d => d.id)).size,
  unconverted: currencies.filter(c => fx.toUsd("1", c) === null), converted: currencies.some(c => c !== "USD"),
  rate_date: fx.rate_date, rate_source: fx.rate_source,
 };
}
