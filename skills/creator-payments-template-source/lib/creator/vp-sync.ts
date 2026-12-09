import "server-only";

import { executeQuery, queryRows } from "@/lib/db";

export interface VpTicketInput {
  id: string;
  ref_no: number | null;
  payee: string | null;
  handle_key: string | null;
  category: string | null;
  status: string;
  amount: number | null;
  currency: string | null;
  next_step: string | null;
  requested_on: string | null;
  paid_on: string | null;
  source_updated_at: string | null;
}

const ID_RE = /^[A-Za-z0-9_-]{3,64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(v: unknown, max = 2000): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function day(v: unknown): string | null {
  const s = str(v, 40);
  if (!s) return null;
  return DAY_RE.test(s.slice(0, 10)) ? s.slice(0, 10) : null;
}

function iso(v: unknown): string | null {
  const s = str(v, 60);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** The creator's X handle written in the payee as "Name (@handle)". */
export function handleFromPayee(payee: string | null): string | null {
  const m = /@([A-Za-z0-9_]{1,15})/.exec(payee ?? "");
  return m ? m[1].toLowerCase() : null;
}

export function validateTickets(raw: unknown): { tickets: VpTicketInput[]; errors: string[] } {
  const errors: string[] = [];
  const tickets: VpTicketInput[] = [];
  if (!Array.isArray(raw)) return { tickets, errors: ["tickets must be an array"] };
  raw.forEach((t, i) => {
    const o = (t ?? {}) as Record<string, unknown>;
    const id = String(o.id ?? "");
    const status = str(o.status, 40);
    if (!ID_RE.test(id) || !status) {
      errors.push(`tickets[${i}] needs id and status`);
      return;
    }
    const payee = str(o.payee, 300);
    const ref = numOrNull(o.ref_no);
    tickets.push({
      id,
      ref_no: ref == null ? null : Math.round(ref),
      payee,
      handle_key: handleFromPayee(payee),
      category: str(o.category, 40),
      status,
      amount: numOrNull(o.amount),
      currency: str(o.currency, 10),
      next_step: str(o.next_step, 2000),
      requested_on: day(o.requested_on),
      paid_on: day(o.paid_on),
      source_updated_at: iso(o.updated_at ?? o.source_updated_at),
    });
  });
  return { tickets, errors };
}

/** Replace the mirrored tickets with one complete Vendor Payments listing and record the run. */
export async function saveVpSync(tickets: VpTicketInput[]): Promise<{ synced_at: string; saved: number; removed: number }> {
  const now = new Date().toISOString();
  for (let i = 0; i < tickets.length; i += 100) {
    const chunk = tickets.slice(i, i + 100);
    const values: string[] = [];
    const params: (string | number | null)[] = [];
    for (const t of chunk) {
      values.push("(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      params.push(t.id, t.ref_no, t.payee, t.handle_key, t.category, t.status, t.amount, t.currency, t.next_step, t.requested_on, t.paid_on, t.source_updated_at, now);
    }
    await executeQuery(
      `INSERT INTO vp_tickets (id, ref_no, payee, handle_key, category, status, amount, currency, next_step, requested_on, paid_on, source_updated_at, synced_at)
       VALUES ${values.join(", ")}
       ON CONFLICT (id) DO UPDATE SET ref_no = EXCLUDED.ref_no, payee = EXCLUDED.payee, handle_key = EXCLUDED.handle_key,
         category = EXCLUDED.category, status = EXCLUDED.status, amount = EXCLUDED.amount, currency = EXCLUDED.currency,
         next_step = EXCLUDED.next_step, requested_on = EXCLUDED.requested_on, paid_on = EXCLUDED.paid_on,
         source_updated_at = EXCLUDED.source_updated_at, synced_at = EXCLUDED.synced_at`,
      params,
    );
  }
  // Tickets missing from a complete listing were deleted in Vendor Payments.
  const before = await countRows();
  await executeQuery("DELETE FROM vp_tickets WHERE synced_at <> ?", [now]);
  const after = await countRows();
  await executeQuery("INSERT INTO vp_sync_runs (synced_at, ticket_count) VALUES (?, ?)", [now, tickets.length]);
  return { synced_at: now, saved: tickets.length, removed: Math.max(0, before - after) };
}

async function countRows(): Promise<number> {
  const [r] = await queryRows<{ n: string }>("SELECT COUNT(*)::text AS n FROM vp_tickets");
  return Number(r?.n ?? 0);
}
