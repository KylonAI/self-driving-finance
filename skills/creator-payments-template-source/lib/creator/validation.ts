import { COUNTRY_CODES, IBAN_COUNTRIES, localCodeRule, normalizeHandle } from "./constants";

export type FieldErrors = Record<string, string>;

export const PAYMENT_SCOPES = ["1_post", "1_quote", "1_post_3_quotes", "other"] as const;
export const PAYMENT_SCOPE_LABELS: Record<string, string> = { "1_post": "1 post", "1_quote": "1 quote", "1_post_3_quotes": "1 post + 3 quotes", other: "Other" };
export function paymentScopeText(scope: unknown, other: unknown): string {
  const s = String(scope ?? "");
  if (!s) return "";
  if (s === "other") return String(other ?? "").trim() || "Other";
  return PAYMENT_SCOPE_LABELS[s] ?? s;
}

export interface PaymentFormValues {
  x_handle: string;
  full_name: string;
  email: string;
  email_confirm: string;
  phone: string;
  country: string;
  payee_type: "" | "individual" | "business";
  business_name: string;
  address_line1: string;
  address_line2: string;
  city: string;
  region: string;
  postal_code: string;
  agreed_fee_usd: string;
  payment_scope: "" | "1_post" | "1_quote" | "1_post_3_quotes" | "other";
  payment_scope_other: string;
  payment_method: "bank_transfer" | "stripe" | "paypal" | "";
  bank_account_holder: string;
  bank_name: string;
  bank_address: string;
  bank_country: string;
  account_currency: string;
  account_number: string;
  swift_bic: string;
  local_code: string;
  account_type: string;
  stripe_link_deposit: string;
  stripe_link_final: string;
  stripe_email: string;
  paypal_invoice_url: string;
  tax_status: string;
  fx_consent: boolean;
  holder_relation: "self" | "company" | "other" | "";
  holder_country: string;
  holder_authorized: boolean;
  notes: string;
  confirm: boolean;
  website: string; // honeypot
}

export const emptyPaymentForm: PaymentFormValues = {
  x_handle: "", full_name: "", email: "", email_confirm: "", phone: "", country: "", payee_type: "",
  business_name: "", address_line1: "", address_line2: "", city: "", region: "", postal_code: "",
  agreed_fee_usd: "", payment_scope: "", payment_scope_other: "", payment_method: "", bank_account_holder: "", bank_name: "", bank_address: "",
  bank_country: "", account_currency: "", account_number: "", swift_bic: "", local_code: "",
  account_type: "", stripe_link_deposit: "", stripe_link_final: "", stripe_email: "", paypal_invoice_url: "", tax_status: "",
  fx_consent: false, holder_relation: "self", holder_country: "", holder_authorized: false,
  notes: "", confirm: false, website: "",
};

export interface PostFormValues {
  x_handle: string;
  email: string;
  post_url: string;
  extra_urls: string;
  posted_on: string;
  stripe_link_final: string;
  notes: string;
  website: string;
}

export const emptyPostForm: PostFormValues = {
  x_handle: "", email: "", post_url: "", extra_urls: "", posted_on: "", stripe_link_final: "", notes: "", website: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const SWIFT_RE = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/;

export function compact(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

function str(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}


// Airwallex needs the account holder's address (street, city, postcode; state in some countries) to create a bank beneficiary.
const NO_POSTCODE = new Set(["AE", "HK", "QA"]);
const REGION_REQUIRED = new Set(["US", "CA", "AU", "IN", "CN", "BR", "MX"]);
const POSTCODE_RULES: Record<string, { re: RegExp; hint: string }> = {
  US: { re: /^\d{5}(-\d{4})?$/, hint: "ZIP codes are 5 digits, for example 94303." },
  ID: { re: /^\d{5}$/, hint: "Indonesian postal codes are 5 digits, for example 10110." },
  CA: { re: /^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/, hint: "Canadian postal codes look like K1A 0B1." },
  GB: { re: /^[A-Za-z]{1,2}\d[A-Za-z\d]? ?\d[A-Za-z]{2}$/, hint: "UK postcodes look like SW1A 1AA." },
  AU: { re: /^\d{4}$/, hint: "Australian postcodes are 4 digits." },
  IN: { re: /^\d{6}$/, hint: "PIN codes are 6 digits." },
  SG: { re: /^\d{6}$/, hint: "Singapore postal codes are 6 digits." },
  DE: { re: /^\d{5}$/, hint: "Postal codes in Germany are 5 digits." },
  FR: { re: /^\d{5}$/, hint: "Postal codes in France are 5 digits." },
  JP: { re: /^\d{3}-?\d{4}$/, hint: "Japanese postal codes look like 100-0001." },
};
export function addressRules(country: string) {
  return {
    postcodeRequired: !NO_POSTCODE.has(country),
    regionRequired: REGION_REQUIRED.has(country),
    postcodeLabel: country === "US" ? "ZIP code" : country === "GB" ? "Postcode" : country === "IN" ? "PIN code" : "Postal code",
    regionLabel: country === "US" || country === "AU" ? "State" : country === "CA" ? "Province" : "State / Province",
  };
}
const PO_BOX_RE = /\bp\.?\s*o\.?\s*box\b|\bpost\s+office\s+box\b/i;

function requireText(errors: FieldErrors, key: string, value: string, message: string) {
  if (!value) errors[key] = message;
}

export function isPaypalUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (host === "paypal.com" || host.endsWith(".paypal.com") || host === "paypal.me" || host === "www.paypal.me");
  } catch {
    return false;
  }
}

// A PayPal invoice link (paypal.com/invoice/...), not a paypal.me page: we pay invoices by card as a guest.
export function isPaypalInvoiceUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (host === "paypal.com" || host.endsWith(".paypal.com")) && /\/invoice/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function isStripeUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && (url.hostname === "stripe.com" || url.hostname.endsWith(".stripe.com"));
  } catch {
    return false;
  }
}

export function ibanChecksumOk(raw: string): boolean {
  const iban = compact(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

export function readPaymentForm(input: Record<string, unknown>): PaymentFormValues {
  return {
    x_handle: normalizeHandle(str(input.x_handle, 100)),
    full_name: str(input.full_name, 200),
    email: str(input.email, 200).toLowerCase(),
    email_confirm: str(input.email_confirm, 200).toLowerCase(),
    phone: str(input.phone, 40),
    country: str(input.country, 2).toUpperCase(),
    payee_type: input.payee_type === "business" ? "business" : input.payee_type === "individual" ? "individual" : "",
    business_name: str(input.business_name, 200),
    address_line1: str(input.address_line1, 200),
    address_line2: str(input.address_line2, 200),
    city: str(input.city, 100),
    region: str(input.region, 100),
    postal_code: str(input.postal_code, 20),
    agreed_fee_usd: str(input.agreed_fee_usd, 20).replace(/[,\s$]/g, ""),
    payment_scope: (PAYMENT_SCOPES as readonly string[]).includes(String(input.payment_scope)) ? (input.payment_scope as PaymentFormValues["payment_scope"]) : "",
    payment_scope_other: str(input.payment_scope_other, 300),
    payment_method: input.payment_method === "stripe" ? "stripe" : input.payment_method === "paypal" ? "paypal" : input.payment_method === "bank_transfer" ? "bank_transfer" : "",
    bank_account_holder: str(input.bank_account_holder, 200),
    bank_name: str(input.bank_name, 200),
    bank_address: str(input.bank_address, 300),
    bank_country: str(input.bank_country, 2).toUpperCase(),
    account_currency: str(input.account_currency, 10).toUpperCase(),
    account_number: str(input.account_number, 60),
    swift_bic: compact(str(input.swift_bic, 20)),
    local_code: str(input.local_code, 30),
    account_type: str(input.account_type, 20),
    stripe_link_deposit: str(input.stripe_link_deposit, 500),
    stripe_link_final: str(input.stripe_link_final, 500),
    stripe_email: str(input.stripe_email, 200).toLowerCase(),
    paypal_invoice_url: str(input.paypal_invoice_url, 500),
    tax_status: str(input.tax_status, 30),
    fx_consent: input.fx_consent === true,
    holder_relation: input.holder_relation === "company" ? "company" : input.holder_relation === "other" ? "other" : input.holder_relation === "self" ? "self" : "",
    holder_country: str(input.holder_country, 2).toUpperCase(),
    holder_authorized: input.holder_authorized === true,
    notes: str(input.notes, 2000),
    confirm: input.confirm === true,
    website: str(input.website, 200),
  };
}

export function validatePaymentForm(v: PaymentFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!HANDLE_RE.test(v.x_handle)) errors.x_handle = "Enter your X handle, for example @yourbrand.";
  // Stripe needs only the handle and the invoice link: the invoice already carries name, email and amount.
  // Stripe and PayPal invoices already carry name, email and amount, so only the handle and the link are needed.
  if (v.payment_method !== "stripe" && v.payment_method !== "paypal") {
    requireText(errors, "full_name", v.full_name, "Enter your full name.");
    if (!EMAIL_RE.test(v.email)) errors.email = "Enter a valid email address.";
    const fee = Number(String(v.agreed_fee_usd).replace(/[,\s$]/g, ""));
    if (!String(v.agreed_fee_usd).trim() || !Number.isFinite(fee) || fee <= 0) errors.agreed_fee_usd = "Enter the agreed amount in USD.";
    if (!(PAYMENT_SCOPES as readonly string[]).includes(v.payment_scope)) errors.payment_scope = "Choose what this payment covers.";
    else if (v.payment_scope === "other" && !v.payment_scope_other.trim()) errors.payment_scope_other = "Describe what this payment covers.";
  } else {
    if (v.email && !EMAIL_RE.test(v.email)) errors.email = "Enter a valid email address.";
  }

  if (v.payment_method === "bank_transfer") {
    if (!(COUNTRY_CODES as readonly string[]).includes(v.country)) errors.country = "Choose the country of this address.";
    if (v.payee_type !== "individual" && v.payee_type !== "business") errors.payee_type = "Choose personal or business.";
    else if (v.payee_type === "business" && !v.business_name.trim()) errors.business_name = "Enter the company's registered name.";
    if (v.account_currency !== "USD" && v.account_currency !== "NON_USD") errors.account_currency = "Choose the currency your account receives.";
    else if (v.account_currency === "NON_USD" && !v.fx_consent) errors.fx_consent = "Please tick this box so we can pay a non-USD account.";
    requireText(errors, "bank_account_holder", v.bank_account_holder, "Enter the name exactly as it appears on the bank account.");
    requireText(errors, "bank_name", v.bank_name, "Enter your bank's name.");
    if (!(COUNTRY_CODES as readonly string[]).includes(v.bank_country)) errors.bank_country = "Choose the country where the bank account is held.";
    // Creators in India are paid by PayPal invoice instead of bank transfer.
    else if (v.bank_country === "IN" || v.country === "IN") errors.payment_method = "For creators in India we pay by PayPal invoice. Please choose PayPal.";
    const usesIban = IBAN_COUNTRIES.has(v.bank_country);
    if (!v.account_number) {
      errors.account_number = usesIban ? "Enter your IBAN." : "Enter your account number.";
    } else if (usesIban && !ibanChecksumOk(v.account_number)) {
      errors.account_number = "That IBAN does not look right. Copy it from your bank app.";
    }
    const swiftRequired = v.bank_country !== "US";
    if (v.swift_bic && !SWIFT_RE.test(v.swift_bic)) errors.swift_bic = "SWIFT/BIC codes are 8 or 11 characters, for example CMFGUS33.";
    else if (!v.swift_bic && swiftRequired) errors.swift_bic = "Enter your bank's SWIFT/BIC code.";
    const rule = localCodeRule(v.bank_country);
    const code = compact(v.local_code);
    if (rule.required && !code) errors.local_code = `Enter your ${rule.label}.`;
    else if (code && rule.pattern && !rule.pattern.test(code)) errors.local_code = rule.hint;
    if (v.bank_country === "US" && v.account_type !== "checking" && v.account_type !== "savings") errors.account_type = "Choose checking or savings.";
    const addrCountry = v.country;
    const ar = addressRules(addrCountry);
    if (!v.address_line1) errors.address_line1 = "Enter the street address.";
    else if (PO_BOX_RE.test(v.address_line1)) errors.address_line1 = "Banks need a street address, not a P.O. box.";
    requireText(errors, "city", v.city, "Enter the city.");
    if (ar.regionRequired) requireText(errors, "region", v.region, `Enter the ${ar.regionLabel.toLowerCase()}.`);
    const pc = v.postal_code.trim();
    const pcRule = POSTCODE_RULES[addrCountry];
    if (!pc && ar.postcodeRequired) errors.postal_code = `Enter the ${ar.postcodeLabel.toLowerCase()}.`;
    else if (pc && pcRule && !pcRule.re.test(pc)) errors.postal_code = pcRule.hint;
  } else if (v.payment_method === "stripe") {
    if (!isStripeUrl(v.stripe_link_deposit)) errors.stripe_link_deposit = "Paste a Stripe payment link or invoice link (https://buy.stripe.com/... or https://invoice.stripe.com/...).";
  } else if (v.payment_method === "paypal") {
    // PayPal was retired 2026-10-15 and reopened for creators in India only.
    if (v.country !== "IN") errors.country = "PayPal is only for creators based in India. Please choose bank transfer or Stripe.";
    if (!isPaypalInvoiceUrl(v.paypal_invoice_url)) errors.paypal_invoice_url = "Paste the PayPal invoice link (https://www.paypal.com/invoice/p/#...), not a paypal.me link.";
  } else {
    errors.payment_method = "Choose how you want to be paid.";
  }
  return errors;
}

export function detectPlatform(url: string): "x" | "linkedin" | "other" | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.replace(/^www\./, "").replace(/^mobile\./, "");
    if (host === "x.com" || host === "twitter.com") return /\/status(es)?\/\d+/.test(parsed.pathname) ? "x" : null;
    if (host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in") return "linkedin";
    return "other";
  } catch {
    return null;
  }
}

export function readPostForm(input: Record<string, unknown>): PostFormValues {
  return {
    x_handle: normalizeHandle(str(input.x_handle, 100)),
    email: str(input.email, 200).toLowerCase(),
    post_url: str(input.post_url, 500),
    extra_urls: str(input.extra_urls, 2000),
    posted_on: str(input.posted_on, 10),
    stripe_link_final: str(input.stripe_link_final, 500),
    notes: str(input.notes, 2000),
    website: str(input.website, 200),
  };
}

export function splitExtraUrls(value: string): string[] {
  return value.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
}

export function validatePostForm(v: PostFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!HANDLE_RE.test(v.x_handle)) errors.x_handle = "Enter your X handle, for example @yourbrand.";
  if (v.email && !EMAIL_RE.test(v.email)) errors.email = "Enter a valid email address.";
  if (!detectPlatform(v.post_url)) errors.post_url = "Paste the full link to the post, for example https://x.com/you/status/123.";
  const badExtra = splitExtraUrls(v.extra_urls).find((u) => !detectPlatform(u));
  if (badExtra) errors.extra_urls = `This link does not look right: ${badExtra}`;
  if (v.posted_on && !/^\d{4}-\d{2}-\d{2}$/.test(v.posted_on)) errors.posted_on = "Use the date picker.";
  if (v.stripe_link_final && !isStripeUrl(v.stripe_link_final)) errors.stripe_link_final = "This must be a Stripe link.";
  return errors;
}
