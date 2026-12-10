import { emptyPaymentForm, validatePaymentForm, type FieldErrors, type PaymentFormValues } from "@/lib/creator/validation";

/**
 * UGC creator payment details. Same fields and checks as the Creator
 * Payments form, without amounts, payment scope or X handle (the invite's application ID ties the
 * row to the creator), only Stripe or bank transfer, and with three UGC rules on top:
 * - legal name, email, phone and address are required for both methods;
 * - a bank account that isn't the creator's own needs the owner and a tick authorising payment to it;
 * - outside the US the account must be able to receive international transfers (required tick).
 * The tax form (W-9 / W-8BEN / W-8BEN-E) can come with this or later through the same link.
 */
export type UgcPaymentValues = Omit<PaymentFormValues, "x_handle" | "agreed_fee_usd" | "payment_scope" | "payment_scope_other"> & {
  intl_transfer_ok: boolean;
  // Tax form details: asked with the upload so the team can check the signed form.
  us_tin_type: "" | "ssn" | "ein";
  us_tin: string;
  foreign_tin: string;
  residence_country: string;
  treaty_claim: "" | "yes" | "no";
  treaty_article: string;
  treaty_rate: string;
  tax_signed_on: string;
};

export const emptyUgcPaymentForm: UgcPaymentValues = (() => {
  const { x_handle: _x, agreed_fee_usd: _f, payment_scope: _s, payment_scope_other: _o, ...rest } = emptyPaymentForm;
  return {
    ...rest, payment_method: "bank_transfer", holder_relation: "self", intl_transfer_ok: false,
    us_tin_type: "", us_tin: "", foreign_tin: "", residence_country: "", treaty_claim: "", treaty_article: "", treaty_rate: "", tax_signed_on: "",
  };
})();

export const TAX_FORMS = {
  us_person: { form: "w9", label: "W-9", who: "US person (citizen, green card holder or US company)" },
  non_us_individual: { form: "w8ben", label: "W-8BEN", who: "Non-US individual" },
  non_us_business: { form: "w8bene", label: "W-8BEN-E", who: "Non-US company" },
} as const;
export type TaxStatus = keyof typeof TAX_FORMS;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BANK_KEYS = ["bank_account_holder", "bank_name", "bank_country", "account_currency", "fx_consent", "account_number", "swift_bic", "local_code", "account_type"];

/** The country the money lands in: the bank's country, or for Stripe the creator's own country. */
export function payoutCountry(v: Pick<UgcPaymentValues, "payment_method" | "bank_country" | "country">): string {
  return v.payment_method === "bank_transfer" ? v.bank_country : v.country;
}

export function validateUgcPayment(v: UgcPaymentValues): FieldErrors {
  const stripe = v.payment_method === "stripe";
  const base: PaymentFormValues = {
    ...v,
    x_handle: "ugc_creator", agreed_fee_usd: "1", payment_scope: "1_post", payment_scope_other: "",
    // Run the shared bank-transfer checks for both methods so name, email and address are always checked;
    // for Stripe, stand-in bank values keep the bank-only checks quiet and their errors are dropped below.
    payment_method: "bank_transfer",
    ...(stripe ? { bank_account_holder: "x", bank_name: "x", bank_country: "US", account_currency: "USD", account_number: "1", local_code: "021000021", account_type: "checking", swift_bic: "" } : {}),
  };
  const errors = validatePaymentForm(base);
  delete errors.x_handle; delete errors.agreed_fee_usd; delete errors.payment_scope; delete errors.payment_scope_other;
  if (stripe) for (const k of BANK_KEYS) delete errors[k];
  // The India-to-PayPal rule belongs to the X creator payments form; UGC creators are paid by Stripe or bank transfer only.
  if (errors.payment_method?.includes("India")) delete errors.payment_method;
  if (v.payment_method !== "bank_transfer" && v.payment_method !== "stripe") errors.payment_method = "Choose bank transfer or Stripe.";
  if (!v.phone.trim()) errors.phone = "Enter a phone number, with the country code.";
  else if (!/^\+?[0-9 ()-]{6,20}$/.test(v.phone.trim())) errors.phone = "Use digits only, with the country code, for example +1 415 555 0100.";
  if (stripe && !EMAIL_RE.test(v.stripe_email)) errors.stripe_email = "Enter the email of your Stripe account.";
  if (!stripe) {
    if (v.holder_relation !== "self" && v.holder_relation !== "company" && v.holder_relation !== "other") errors.holder_relation = "Choose who owns this account.";
    else if (v.holder_relation !== "self" && !v.holder_authorized) errors.holder_authorized = "Tick this to confirm we can pay this account.";
  }
  const pc = payoutCountry(v);
  if (pc && pc !== "US" && !v.intl_transfer_ok) errors.intl_transfer_ok = "Tick this to confirm your account can receive international transfers.";
  if (v.tax_status && !(v.tax_status in TAX_FORMS)) errors.tax_status = "Choose which tax form applies to you.";
  return errors;
}

/** Checks the tax form details; run when a signed form is uploaded. */
export function validateTaxDetails(v: UgcPaymentValues, today = new Date()): FieldErrors {
  const errors: FieldErrors = {};
  if (!(v.tax_status in TAX_FORMS)) { errors.tax_status = "Choose which tax form this is."; return errors; }
  if (v.tax_status === "us_person") {
    if (v.us_tin_type !== "ssn" && v.us_tin_type !== "ein") errors.us_tin_type = "Choose SSN or EIN.";
    else if (!/^\d{9}$/.test(v.us_tin.replace(/[\s-]/g, ""))) errors.us_tin = v.us_tin_type === "ssn" ? "An SSN has 9 digits, for example 123-45-6789." : "An EIN has 9 digits, for example 12-3456789.";
  } else {
    if (!v.foreign_tin.trim()) errors.foreign_tin = "Enter your tax ID number from your country of residence.";
    if (!/^[A-Z]{2}$/.test(v.residence_country)) errors.residence_country = "Choose your country of residence for tax.";
    if (v.treaty_claim !== "yes" && v.treaty_claim !== "no") errors.treaty_claim = "Say whether you claim a tax treaty rate (Part II of the form).";
    else if (v.treaty_claim === "yes") {
      if (!v.treaty_article.trim()) errors.treaty_article = "Enter the treaty article you claim, for example Article 12.";
      const r = Number(v.treaty_rate);
      if (v.treaty_rate.trim() === "" || !Number.isFinite(r) || r < 0 || r > 30) errors.treaty_rate = "Enter the rate you claim, from 0 to 30 (%).";
    }
  }
  const signed = /^\d{4}-\d{2}-\d{2}$/.test(v.tax_signed_on) ? new Date(`${v.tax_signed_on}T00:00:00Z`) : null;
  if (!signed || Number.isNaN(signed.getTime())) errors.tax_signed_on = "Enter the date you signed the form.";
  else if (signed.getTime() > today.getTime() + 86_400_000) errors.tax_signed_on = "The signing date can't be in the future.";
  return errors;
}

/** W-8BEN and W-8BEN-E stay valid until 31 December of the third year after signing; a W-9 doesn't expire. */
export function taxExpiry(taxStatus: string, signedOn: string): string | null {
  if (taxStatus === "us_person" || !/^\d{4}-/.test(signedOn)) return null;
  return `${Number(signedOn.slice(0, 4)) + 3}-12-31`;
}

/** "•••• 1234" from an account number or IBAN; never more than the last four characters. */
export function lastFour(value: string | null | undefined): string {
  const s = String(value ?? "").replace(/\s+/g, "");
  return s ? `•••• ${s.slice(-4)}` : "";
}
