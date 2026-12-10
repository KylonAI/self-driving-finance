import "server-only";

import { randomUUID } from "node:crypto";
import { executeQuery, queryRows, type DbRow } from "@/lib/db";
import { compact, splitExtraUrls, detectPlatform, type PaymentFormValues, type PostFormValues } from "./validation";
import { IBAN_COUNTRIES, handleKey, localCodeRule, PAYMENT_STATUS_OPTIONS, POST_STATUS_OPTIONS } from "./constants";

export const PAYMENT_COLUMNS = [
  "x_handle", "full_name", "email", "phone", "country", "payee_type", "business_name", "address_line1",
  "address_line2", "city", "region", "postal_code", "agreed_fee_usd", "payment_scope", "payment_scope_other", "payment_method", "bank_account_holder",
  "bank_name", "bank_address", "bank_country", "account_currency", "account_number", "swift_bic",
  "local_code_type", "local_code", "account_type", "stripe_link_deposit", "stripe_link_final", "stripe_email", "paypal_invoice_url",
  "tax_status", "fx_consent", "holder_relation", "holder_country", "holder_authorized", "notes", "status", "deposit_paid_on", "final_paid_on", "internal_notes",
] as const;

export const POST_COLUMNS = [
  "x_handle", "email", "post_url", "extra_urls", "platform", "posted_on", "stripe_link_final", "notes",
  "payment_detail_id", "status", "internal_notes",
] as const;

const PAYMENT_EDITABLE = new Set(["status", "deposit_paid_on", "final_paid_on", "internal_notes", "agreed_fee_usd"]);
const POST_EDITABLE = new Set(["status", "internal_notes", "payment_detail_id"]);

function nullable(value: string): string | null {
  return value ? value : null;
}

function dateOnly(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

function instant(value: unknown): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

export function toRecord(entity: "payment_details" | "post_submissions", row: DbRow) {
  const columns = entity === "payment_details" ? PAYMENT_COLUMNS : POST_COLUMNS;
  const data: Record<string, unknown> = {};
  for (const col of columns) {
    const value = row[col];
    if (col === "agreed_fee_usd") data[col] = value == null ? null : Number(value);
    else if (col.endsWith("_on")) data[col] = dateOnly(value);
    else data[col] = value ?? null;
  }
  return {
    entity_id: entity,
    record_id: String(row.id),
    data,
    created_at: instant(row.created_at) ?? undefined,
    updated_at: instant(row.updated_at) ?? undefined,
  };
}

export async function insertPaymentDetails(v: PaymentFormValues) {
  const id = `pay_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const key = handleKey(v.x_handle);
  const bank = v.payment_method === "bank_transfer";
  const stripe = v.payment_method === "stripe";
  const paypal = v.payment_method === "paypal";
  const rule = localCodeRule(v.bank_country);
  const accountNumber = bank
    ? IBAN_COUNTRIES.has(v.bank_country) ? compact(v.account_number) : v.account_number.replace(/\s+/g, "")
    : "";
  const localCode = bank && v.local_code ? compact(v.local_code) : "";

  // An older submission from the same handle stays for audit, marked superseded unless already paid against.
  await executeQuery(
    "UPDATE payment_details SET status = 'superseded', updated_at = now() WHERE handle_key = ? AND status IN ('new', 'checking', 'needs_fix', 'verified', 'approved')",
    [key],
  );

  const values: Record<string, string | number | boolean | null> = {
    id,
    x_handle: v.x_handle,
    handle_key: key,
    full_name: v.full_name,
    email: v.email,
    phone: nullable(v.phone),
    country: v.country,
    payee_type: v.payee_type || "individual",
    business_name: v.payee_type === "business" ? nullable(v.business_name) : null,
    address_line1: nullable(v.address_line1),
    address_line2: nullable(v.address_line2),
    city: nullable(v.city),
    region: nullable(v.region),
    postal_code: nullable(v.postal_code),
    agreed_fee_usd: v.agreed_fee_usd && Number.isFinite(Number(v.agreed_fee_usd)) ? Number(v.agreed_fee_usd) : null,
    payment_scope: nullable(v.payment_scope),
    payment_scope_other: v.payment_scope === "other" ? nullable(v.payment_scope_other.trim()) : null,
    payment_method: v.payment_method,
    bank_account_holder: bank ? v.bank_account_holder : null,
    bank_name: bank ? v.bank_name : null,
    bank_address: null,
    bank_country: bank ? v.bank_country : null,
    account_currency: bank ? nullable(v.account_currency) : null,
    account_number: bank ? accountNumber : null,
    swift_bic: bank ? nullable(v.swift_bic) : null,
    local_code_type: bank && localCode ? rule.type : null,
    local_code: bank ? nullable(localCode) : null,
    account_type: bank ? nullable(v.account_type) : null,
    stripe_link_deposit: stripe ? v.stripe_link_deposit.trim() : null,
    stripe_link_final: stripe ? nullable(v.stripe_link_final) : null,
    stripe_email: stripe ? nullable(v.stripe_email) ?? v.email : null,
    paypal_invoice_url: paypal ? v.paypal_invoice_url.trim() : null,
    tax_status: nullable(v.tax_status),
    fx_consent: bank ? v.account_currency === "NON_USD" && v.fx_consent : null,
    holder_relation: null,
    holder_country: null,
    holder_authorized: null,
    notes: nullable(v.notes),
  };
  const cols = Object.keys(values);
  await executeQuery(
    `INSERT INTO payment_details (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => values[c]),
  );
  return id;
}

export async function insertPostSubmission(v: PostFormValues) {
  const id = `post_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const key = handleKey(v.x_handle);
  const latest = await queryRows<{ id: string }>(
    "SELECT id FROM payment_details WHERE handle_key = ? AND status <> 'superseded' ORDER BY created_at DESC LIMIT 1",
    [key],
  );
  const extras = splitExtraUrls(v.extra_urls);
  await executeQuery(
    `INSERT INTO post_submissions (id, x_handle, handle_key, email, post_url, extra_urls, platform, posted_on, stripe_link_final, notes, payment_detail_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, v.x_handle, key, nullable(v.email), v.post_url, extras.length ? extras.join("\n") : null,
      detectPlatform(v.post_url) ?? "other", v.posted_on || null, nullable(v.stripe_link_final),
      nullable(v.notes), latest[0]?.id ?? null,
    ],
  );
  if (v.stripe_link_final && latest[0]) {
    await executeQuery(
      "UPDATE payment_details SET stripe_link_final = COALESCE(stripe_link_final, ?), updated_at = now() WHERE id = ? AND payment_method = 'stripe'",
      [v.stripe_link_final, latest[0].id],
    );
  }
  return id;
}

export async function listRecords(entity: "payment_details" | "post_submissions", limit: number, offset: number, handle?: string) {
  const where = handle ? "WHERE handle_key = ?" : "";
  const params = handle ? [handleKey(handle), limit + 1, offset] : [limit + 1, offset];
  const rows = await queryRows<DbRow>(
    `SELECT * FROM ${entity} ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    params,
  );
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

export async function getRecord(entity: "payment_details" | "post_submissions", id: string) {
  const rows = await queryRows<DbRow>(`SELECT * FROM ${entity} WHERE id = ?`, [id]);
  return rows[0] ?? null;
}

export async function updateRecord(entity: "payment_details" | "post_submissions", id: string, patch: Record<string, unknown>) {
  const editable = entity === "payment_details" ? PAYMENT_EDITABLE : POST_EDITABLE;
  const statusIds: readonly string[] = (entity === "payment_details" ? PAYMENT_STATUS_OPTIONS : POST_STATUS_OPTIONS).map((o) => o.id);
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  for (const [key, raw] of Object.entries(patch)) {
    if (!editable.has(key)) return { error: `Field ${key} cannot be changed.` } as const;
    let value: string | number | null = raw == null || raw === "" ? null : (raw as string | number);
    if (key === "status") {
      if (typeof value !== "string" || !statusIds.includes(value)) return { error: "Unknown status." } as const;
    } else if (key.endsWith("_on")) {
      if (value !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return { error: `${key} must be YYYY-MM-DD.` } as const;
    } else if (key === "agreed_fee_usd") {
      if (value !== null && !Number.isFinite(Number(value))) return { error: "agreed_fee_usd must be a number." } as const;
      value = value === null ? null : Number(value);
    } else if (value !== null) {
      value = String(value).slice(0, 4000);
    }
    sets.push(`${key} = ?`);
    params.push(value);
  }
  if (!sets.length) return { error: "Nothing to update." } as const;
  await executeQuery(`UPDATE ${entity} SET ${sets.join(", ")}, updated_at = now() WHERE id = ?`, [...params, id]);
  const row = await getRecord(entity, id);
  return row ? ({ row } as const) : ({ error: "not_found" } as const);
}
