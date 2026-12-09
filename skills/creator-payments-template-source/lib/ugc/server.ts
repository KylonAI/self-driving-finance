import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { executeQuery, queryRows, type DbRow } from "@/lib/db";
import { IBAN_COUNTRIES, localCodeRule } from "@/lib/creator/constants";
import { compact, readPaymentForm } from "@/lib/creator/validation";
import { TAX_FORMS, lastFour, taxExpiry, type TaxStatus, type UgcPaymentValues } from "./validation";
import { screenNames } from "./sanctions";

/**
 * UGC creator payment details. Invites are created by the approval email
 * Automation (team-only API); each holds an unguessable token that opens /ugc/<token>. Submissions
 * are kept in full (bank details only for the team), and the newest one per application is current.
 */

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export type Invite = { token: string; application_id: string; ugc_record_id: string | null; name: string; email: string; country: string | null; is_test: boolean };

export async function createInvite(input: Omit<Invite, "token"> & { token?: string }): Promise<Invite> {
  const existing = await queryRows<Invite & DbRow>("SELECT * FROM ugc_payment_invites WHERE application_id = ?", [input.application_id]);
  if (existing[0]) return existing[0];
  const token = input.token && /^[A-Za-z0-9_-]{24,64}$/.test(input.token) ? input.token : newToken();
  await executeQuery(
    "INSERT INTO ugc_payment_invites (token, application_id, ugc_record_id, name, email, country, is_test) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [token, input.application_id, input.ugc_record_id, input.name, input.email, input.country, input.is_test],
  );
  return { ...input, token };
}

export async function getInvite(token: string): Promise<Invite | null> {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  const rows = await queryRows<Invite & DbRow>("SELECT * FROM ugc_payment_invites WHERE token = ?", [token]);
  return rows[0] ?? null;
}

export function readUgcForm(input: Record<string, unknown>): UgcPaymentValues {
  const { x_handle: _x, agreed_fee_usd: _f, payment_scope: _s, payment_scope_other: _o, ...rest } = readPaymentForm(input);
  return {
    ...rest,
    payment_method: rest.payment_method === "stripe" ? "stripe" : rest.payment_method === "bank_transfer" ? "bank_transfer" : "",
    stripe_email: typeof input.stripe_email === "string" ? input.stripe_email.trim().slice(0, 200) : "",
    intl_transfer_ok: input.intl_transfer_ok === true,
    us_tin_type: input.us_tin_type === "ssn" ? "ssn" : input.us_tin_type === "ein" ? "ein" : "",
    us_tin: str(input.us_tin, 20),
    foreign_tin: str(input.foreign_tin, 60),
    residence_country: str(input.residence_country, 2).toUpperCase(),
    treaty_claim: input.treaty_claim === "yes" ? "yes" : input.treaty_claim === "no" ? "no" : "",
    treaty_article: str(input.treaty_article, 80),
    treaty_rate: str(input.treaty_rate, 6),
    tax_signed_on: str(input.tax_signed_on, 10),
  };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type TaxFile = { name: string; mime: string; bytes: Buffer };

/** Saves a submission. Without a new tax file, the tax form already on file carries over. */
export async function saveProfile(invite: Invite, v: UgcPaymentValues, tax: TaxFile | null): Promise<string> {
  const id = `ugcpay_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const bank = v.payment_method === "bank_transfer";
  const rule = localCodeRule(v.bank_country);
  const accountNumber = bank ? (IBAN_COUNTRIES.has(v.bank_country) ? compact(v.account_number) : v.account_number.replace(/\s+/g, "")) : null;
  const localCode = bank && v.local_code ? compact(v.local_code) : null;
  const prev = (await queryRows<DbRow>(
    "SELECT tax_status, tax_form_type, tax_file_name, tax_file_mime, tax_file, tax_review, us_tin_type, us_tin, foreign_tin, residence_country, treaty_claim, treaty_article, treaty_rate, tax_signed_on, tax_expires_on FROM ugc_payment_profiles WHERE application_id = ? AND tax_file IS NOT NULL ORDER BY submitted_at DESC LIMIT 1",
    [invite.application_id],
  ))[0];
  const taxStatus = (v.tax_status || (prev?.tax_status as string) || null) as TaxStatus | null;
  const row: Record<string, unknown> = {
    id, token: invite.token, application_id: invite.application_id,
    payment_review: "submitted",
    tax_review: tax ? "submitted" : prev ? String(prev.tax_review) : "missing",
    legal_name: v.full_name, payee_type: v.payee_type || "individual",
    business_name: v.payee_type === "business" ? v.business_name || null : null,
    email: v.email, phone: v.phone.trim(), country: v.country,
    address_line1: v.address_line1, address_line2: v.address_line2 || null, city: v.city,
    region: v.region || null, postal_code: v.postal_code || null,
    payment_method: v.payment_method, stripe_email: bank ? null : v.stripe_email,
    bank_account_holder: bank ? v.bank_account_holder : null, bank_name: bank ? v.bank_name : null,
    bank_country: bank ? v.bank_country : null, account_currency: bank ? v.account_currency || null : null,
    account_number: accountNumber, swift_bic: bank ? v.swift_bic || null : null,
    local_code_type: bank && localCode ? rule.type : null, local_code: localCode,
    account_type: bank ? v.account_type || null : null,
    holder_relation: bank ? v.holder_relation || "self" : null,
    holder_authorized: bank ? v.holder_relation !== "self" && v.holder_authorized : false,
    fx_consent: bank && v.account_currency === "NON_USD" && v.fx_consent,
    intl_transfer_ok: v.intl_transfer_ok,
    tax_status: taxStatus,
    tax_form_type: taxStatus ? TAX_FORMS[taxStatus].form : null,
    tax_file_name: tax ? tax.name : (prev?.tax_file_name as string) ?? null,
    tax_file_mime: tax ? tax.mime : (prev?.tax_file_mime as string) ?? null,
    tax_file: tax ? tax.bytes : (prev?.tax_file as Buffer) ?? null,
    // Tax form details come with a new upload; otherwise the ones on file carry over.
    us_tin_type: tax ? (taxStatus === "us_person" ? v.us_tin_type || null : null) : (prev?.us_tin_type as string) ?? null,
    us_tin: tax ? (taxStatus === "us_person" ? v.us_tin.replace(/[\s-]/g, "") : null) : (prev?.us_tin as string) ?? null,
    foreign_tin: tax ? (taxStatus !== "us_person" ? v.foreign_tin || null : null) : (prev?.foreign_tin as string) ?? null,
    residence_country: tax ? (taxStatus !== "us_person" ? v.residence_country || null : null) : (prev?.residence_country as string) ?? null,
    treaty_claim: tax ? (taxStatus !== "us_person" ? v.treaty_claim === "yes" : null) : (prev?.treaty_claim as boolean) ?? null,
    treaty_article: tax ? (v.treaty_claim === "yes" ? v.treaty_article : null) : (prev?.treaty_article as string) ?? null,
    treaty_rate: tax ? (v.treaty_claim === "yes" ? Number(v.treaty_rate) : null) : (prev?.treaty_rate as number) ?? null,
    tax_signed_on: tax ? v.tax_signed_on || null : prev?.tax_signed_on ? new Date(String(prev.tax_signed_on)).toISOString().slice(0, 10) : null,
    tax_expires_on: tax ? taxExpiry(taxStatus ?? "", v.tax_signed_on) : prev?.tax_expires_on ? new Date(String(prev.tax_expires_on)).toISOString().slice(0, 10) : null,
    notes: v.notes || null,
  };
  await executeQuery("UPDATE ugc_payment_profiles SET status = 'superseded', updated_at = now() WHERE application_id = ? AND status = 'submitted'", [invite.application_id]);
  const cols = Object.keys(row);
  await executeQuery(`INSERT INTO ugc_payment_profiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => row[c] as never));
  return id;
}

/** What the creator sees back: nothing more than the method, the last four and the tax form state. */
export async function publicSummary(token: string) {
  const rows = await queryRows<DbRow>(
    "SELECT payment_method, account_number, stripe_email, bank_name, tax_status, tax_review, tax_file_name, submitted_at FROM ugc_payment_profiles WHERE token = ? AND status = 'submitted' ORDER BY submitted_at DESC LIMIT 1",
    [token],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    method: String(r.payment_method),
    account: r.payment_method === "bank_transfer" ? `${r.bank_name ?? ""} ${lastFour(String(r.account_number ?? ""))}`.trim() : String(r.stripe_email ?? ""),
    taxForm: r.tax_status ? TAX_FORMS[r.tax_status as TaxStatus].label : null,
    taxReview: String(r.tax_review),
    submittedAt: new Date(String(r.submitted_at)).toISOString(),
  };
}

/** Team feed for the #ugc Automation: current submissions after a time, account shown as last four only. */
export async function submissionsSince(after: string) {
  const rows = await queryRows<DbRow>(
    `SELECT p.id, p.application_id, i.ugc_record_id, i.is_test, p.legal_name, p.email, p.country, p.payment_method, p.bank_name, p.bank_country,
            p.account_currency, p.account_number, p.stripe_email, p.holder_relation, p.intl_transfer_ok, p.tax_status, p.tax_review, p.payment_review,
            p.tax_file_name, p.submitted_at, p.us_tin_type, p.foreign_tin, p.residence_country, p.treaty_claim, p.treaty_rate, p.tax_signed_on, p.tax_expires_on,
            p.sanctions_status, p.sanctions_checked_at, p.sanctions_list_date, p.sanctions_matches
       FROM ugc_payment_profiles p JOIN ugc_payment_invites i ON i.token = p.token
      WHERE p.submitted_at > ? ORDER BY p.submitted_at ASC LIMIT 100`,
    [after],
  );
  return rows.map((r) => ({
    id: String(r.id), application_id: String(r.application_id), ugc_record_id: r.ugc_record_id ? String(r.ugc_record_id) : null, is_test: r.is_test === true,
    legal_name: String(r.legal_name), email: String(r.email), country: String(r.country), payment_method: String(r.payment_method),
    account: r.payment_method === "bank_transfer"
      ? `${r.bank_name ?? ""} (${r.bank_country ?? ""}, ${r.account_currency === "USD" ? "USD" : "local currency"}) ${lastFour(String(r.account_number ?? ""))}`.trim()
      : `Stripe ${r.stripe_email ?? ""}`,
    holder_relation: r.holder_relation ? String(r.holder_relation) : null,
    intl_transfer_ok: r.intl_transfer_ok === true,
    tax_form: r.tax_status ? TAX_FORMS[r.tax_status as TaxStatus].label : null,
    tax_review: String(r.tax_review), payment_review: String(r.payment_review),
    has_tax_file: Boolean(r.tax_file_name),
    submitted_at: new Date(String(r.submitted_at)).toISOString(),
    tax: {
      form: r.tax_status ? TAX_FORMS[r.tax_status as TaxStatus].label : null,
      us_tin_type: r.us_tin_type ? String(r.us_tin_type) : null,
      has_foreign_tin: Boolean(r.foreign_tin),
      residence_country: r.residence_country ? String(r.residence_country) : null,
      treaty_claim: r.treaty_claim == null ? null : r.treaty_claim === true,
      treaty_rate: r.treaty_rate == null ? null : Number(r.treaty_rate),
      signed_on: r.tax_signed_on ? new Date(String(r.tax_signed_on)).toISOString().slice(0, 10) : null,
      expires_on: r.tax_expires_on ? new Date(String(r.tax_expires_on)).toISOString().slice(0, 10) : null,
    },
    sanctions: {
      status: String(r.sanctions_status),
      checked_at: r.sanctions_checked_at ? new Date(String(r.sanctions_checked_at)).toISOString() : null,
      list_date: r.sanctions_list_date ? new Date(String(r.sanctions_list_date)).toISOString().slice(0, 10) : null,
      matches: Array.isArray(r.sanctions_matches) ? r.sanctions_matches : [],
    },
  }));
}

/** Screens the payee name, company and account holder against OFAC's lists and stores the result. */
export async function screenProfile(id: string): Promise<{ status: string; listDate: string | null; matches: unknown[] }> {
  const r = (await queryRows<DbRow>("SELECT legal_name, business_name, bank_account_holder FROM ugc_payment_profiles WHERE id = ?", [id]))[0];
  if (!r) throw new Error("profile not found");
  const names = [r.legal_name, r.business_name, r.bank_account_holder].filter(Boolean).map(String);
  try {
    const res = await screenNames(names);
    await executeQuery(
      "UPDATE ugc_payment_profiles SET sanctions_status = CASE WHEN sanctions_status = 'blocked' THEN 'blocked' ELSE ? END, sanctions_checked_at = ?, sanctions_list_date = ?, sanctions_matches = ?, updated_at = now() WHERE id = ?",
      [res.status, res.checkedAt, res.listDate, JSON.stringify(res.matches), id],
    );
    return { status: res.status, listDate: res.listDate, matches: res.matches };
  } catch (e) {
    console.error("sanctions screening failed", e instanceof Error ? e.message : e);
    return { status: "unchecked", listDate: null, matches: [] };
  }
}

/** Re-screens the current profile of each application (all when none given); used before each monthly payout. */
export async function rescreen(applicationIds: string[] | null) {
  const rows = await queryRows<DbRow>(
    applicationIds?.length
      ? `SELECT id, application_id FROM ugc_payment_profiles WHERE status = 'submitted' AND application_id IN (${applicationIds.map(() => "?").join(", ")})`
      : "SELECT id, application_id FROM ugc_payment_profiles WHERE status = 'submitted'",
    applicationIds?.length ? applicationIds : [],
  );
  const out = [];
  for (const r of rows) out.push({ application_id: String(r.application_id), ...(await screenProfile(String(r.id))) });
  return out;
}
