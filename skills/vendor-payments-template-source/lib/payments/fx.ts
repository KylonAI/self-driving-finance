import "server-only";
// Approximate USD for the summary totals only; never used for a payment. Rates are the
// European Central Bank's daily reference rates (via Frankfurter, no key), cached for six
// hours. If that service is unreachable, a fixed table close to recent rates is used and
// the page says so.
const FIXED_PER_USD: Record<string, number> = {
 USD: 1, EUR: 0.92, GBP: 0.78, SGD: 1.33, CHF: 0.88, CAD: 1.37, AUD: 1.5, NZD: 1.65, HKD: 7.8, CNY: 7.2, JPY: 150, INR: 84,
};
type Rates = { at: number; date: string; source: "ecb" | "fixed"; perUsd: Record<string, number> };
let cache: Rates | null = null;
const SIX_HOURS = 6 * 3600 * 1000;

async function usdRates(): Promise<Rates> {
 if (cache && Date.now() - cache.at < SIX_HOURS) return cache;
 try {
  const response = await fetch("https://api.frankfurter.app/latest?from=USD", { cache: "no-store", signal: AbortSignal.timeout(3000) });
  if (response.ok) {
   const body = await response.json() as { date?: unknown; rates?: Record<string, unknown> };
   const rates = Object.fromEntries(Object.entries(body.rates ?? {}).filter(([, v]) => typeof v === "number" && v > 0)) as Record<string, number>;
   if (Object.keys(rates).length && typeof body.date === "string") {
    cache = { at: Date.now(), date: body.date, source: "ecb", perUsd: { ...rates, USD: 1 } };
    return cache;
   }
  }
 } catch { /* fall through to the fixed table */ }
 // Try the live rates again in ten minutes.
 cache = { at: Date.now() - SIX_HOURS + 10 * 60 * 1000, date: "", source: "fixed", perUsd: FIXED_PER_USD };
 return cache;
}

export interface UsdConverter { rate_date: string; rate_source: "ecb" | "fixed"; toUsd(amount: string, currency: string): number | null }
export async function usdConverter(): Promise<UsdConverter> {
 const rates = await usdRates();
 return { rate_date: rates.date, rate_source: rates.source, toUsd: (amount, currency) => rates.perUsd[currency] ? Number(amount) / rates.perUsd[currency] : null };
}

export interface UsdTotals { paid: string; open: string; converted: string[]; unconverted: string[]; rate_date: string; rate_source: "ecb" | "fixed" }
export async function usdTotals(totals: { currency: string; paid: string; open: string }[]): Promise<UsdTotals> {
 const { toUsd, rate_date, rate_source } = await usdConverter();
 let paid = 0, open = 0;
 const converted: string[] = [], unconverted: string[] = [];
 for (const t of totals) {
  const paidUsd = toUsd(t.paid, t.currency), openUsd = toUsd(t.open, t.currency);
  if (paidUsd === null || openUsd === null) { unconverted.push(t.currency); continue; }
  paid += paidUsd;
  open += openUsd;
  if (t.currency !== "USD" && (Number(t.paid) > 0 || Number(t.open) > 0)) converted.push(t.currency);
 }
 return { paid: paid.toFixed(2), open: open.toFixed(2), converted, unconverted, rate_date, rate_source };
}
