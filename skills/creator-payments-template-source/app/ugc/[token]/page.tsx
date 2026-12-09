"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { HeroArt } from "@/components/hero-art";
import { FormCard } from "@/components/flow-nav";
import { CountryPicker } from "@/components/country-picker";
import { FieldRow, FormField, Honeypot, inputClass, scrollToFirstError } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { COUNTRY_CODES, IBAN_COUNTRIES, countryName, localCodeRule } from "@/lib/creator/constants";
import { addressRules, type FieldErrors } from "@/lib/creator/validation";
import { TAX_FORMS, emptyUgcPaymentForm, payoutCountry, taxExpiry, validateTaxDetails, validateUgcPayment, type TaxStatus, type UgcPaymentValues } from "@/lib/ugc/validation";
import { cn } from "@/lib/utils";

/**
 * UGC creator payment details and tax form. Opened only from the link
 * in the approval email; the token in the URL is the creator's own. No amounts, no X handle.
 * Stripe or bank transfer; outside the US the account must take international transfers.
 * Tax form: pick which one applies and upload the signed file (now or later through this link).
 */

const COUNTRIES = [...COUNTRY_CODES].map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
const IRS_LINKS: Record<TaxStatus, string> = {
  us_person: "https://www.irs.gov/pub/irs-pdf/fw9.pdf",
  non_us_individual: "https://www.irs.gov/pub/irs-pdf/fw8ben.pdf",
  non_us_business: "https://www.irs.gov/pub/irs-pdf/fw8bene.pdf",
};

type Summary = { method: string; account: string; taxForm: string | null; taxReview: string; submittedAt: string } | null;
type Invite = { name: string; email: string; country: string | null; applicationId: string; submitted: Summary };

function Choice<T extends string>({ id, value, options, onChange, cols = 2 }: { id: string; value: string; options: readonly { id: T; label: string; hint?: string }[]; onChange: (v: T) => void; cols?: 2 | 3 }) {
  return (
    <div id={id} role="radiogroup" className={cn("grid grid-cols-1 gap-2", cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cn("rounded-[10px] border px-4 py-3 text-left transition-colors", value === o.id ? "border-[#0d0c0b] bg-white" : "border-[#d9d2c3] bg-white/60 hover:bg-white")}>
          <span className="block text-[15px] font-medium text-[#0d0c0b]">{o.label}</span>
          {o.hint ? <span className="block text-[13px] text-muted-foreground">{o.hint}</span> : null}
        </button>
      ))}
    </div>
  );
}

function Tick({ id, checked, onChange, error, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5" data-field={id}>
      <label htmlFor={id} className="flex items-start gap-3 rounded-[10px] border border-[#d9d2c3] bg-white px-4 py-3 text-[14px] leading-[1.5] text-[#0d0c0b]">
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} aria-invalid={error ? true : undefined} className="mt-0.5" />
        <span>{children}</span>
      </label>
      {error ? <p className="text-body-sm text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-5 border-t border-[#e6dfd1] pt-6 first:border-t-0 first:pt-0">
      <p className="text-[16px] font-semibold text-[#0d0c0b]">{title}{note ? <span className="mt-1 block text-body-sm font-normal text-muted-foreground">{note}</span> : null}</p>
      {children}
    </div>
  );
}

export default function UgcPaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [invite, setInvite] = useState<Invite | null | "missing">(null);
  const [values, setValues] = useState<UgcPaymentValues>(emptyUgcPaymentForm);
  const [taxFile, setTaxFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<Summary>(null);

  useEffect(() => {
    fetch(`/api/ugc/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as Invite) : "missing" as const))
      .then((data) => {
        setInvite(data);
        if (data !== "missing") setValues((v) => ({ ...v, full_name: data.name, email: data.email, stripe_email: data.email, country: data.country ?? "" }));
      })
      .catch(() => setInvite("missing"));
  }, [token]);

  const set = <K extends keyof UgcPaymentValues>(key: K, value: UgcPaymentValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key as string]) setErrors((prev) => { const next = { ...prev }; delete next[key as string]; return next; });
  };
  const text = (key: keyof UgcPaymentValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input id={key} value={values[key] as string} onChange={(e) => set(key, e.target.value as never)} aria-invalid={errors[key] ? true : undefined} className={inputClass} {...props} />
  );

  if (invite === null) return <main className="grid min-h-[60vh] place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></main>;
  if (invite === "missing") {
    return (
      <main className="mx-auto max-w-[600px] px-4 py-16 sm:px-5">
        <FormCard title="This link doesn't work" subtitle="Open the link from your approval email again, or reply to that email and we'll send you a new one."><span /></FormCard>
      </main>
    );
  }

  const bank = values.payment_method === "bank_transfer";
  const rule = localCodeRule(values.bank_country);
  const usesIban = IBAN_COUNTRIES.has(values.bank_country);
  const isUS = values.bank_country === "US";
  const addr = addressRules(values.country);
  const pc = payoutCountry(values);
  const shown = done ?? invite.submitted;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setServerError(null);
    const clean = { ...values, swift_bic: values.swift_bic.replace(/[\s-]/g, "").toUpperCase() };
    const found = validateUgcPayment(clean);
    if (taxFile) Object.assign(found, validateTaxDetails(clean));
    if (Object.keys(found).length) { setErrors(found); scrollToFirstError(found); return; }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.set("form", JSON.stringify(clean));
      if (taxFile) body.set("tax_file", taxFile);
      const res = await fetch(`/api/ugc/${encodeURIComponent(token)}`, { method: "POST", body });
      const out = (await res.json().catch(() => ({}))) as { fields?: FieldErrors; message?: string; submitted?: Summary };
      if (res.status === 422 && out.fields) { setErrors(out.fields); scrollToFirstError(out.fields); return; }
      if (!res.ok) { setServerError(out.message ?? "Something went wrong. Please try again."); return; }
      setDone(out.submitted ?? null);
      setTaxFile(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setServerError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[600px] px-4 pb-24 sm:px-5">
      <HeroArt className="mt-2 h-[120px] sm:h-[150px]" position="50% 30%" />
      <div className="pt-6" />
      <FormCard
        title="Payment details and tax form"
        subtitle={`Hi ${invite.name.split(/\s+/)[0]}. Add how you'd like to be paid for the Kylon UGC Creator Program (application ${invite.applicationId}). We can't send any payment until your payment details and tax form are in.`}
      >
        {shown ? (
          <div className="mb-6 rounded-[12px] border border-[#cfe3d3] bg-[#f1f8f2] px-4 py-3 text-[14px] leading-[1.55] text-[#0d0c0b]" role="status">
            <p className="font-medium">{done ? "Thanks, we have your details." : "We already have your details."}</p>
            <p className="text-muted-foreground">
              {shown.method === "bank_transfer" ? "Bank transfer" : "Stripe"}: {shown.account}.{" "}
              {shown.taxForm ? `Tax form: ${shown.taxForm}, ${shown.taxReview === "verified" ? "checked" : "received"}.` : "Tax form: not uploaded yet."}
            </p>
            <p className="text-muted-foreground">To change anything, fill in the form again and send it. The newest version is the one we use.</p>
          </div>
        ) : null}
        <form onSubmit={onSubmit} noValidate className="relative grid gap-5">
          <Honeypot value={values.website} onChange={(v) => set("website", v)} />

          <Section title="About you">
            <FormField id="full_name" label="Legal name" hint="As on your ID or bank account." error={errors.full_name}>{text("full_name", { autoComplete: "name" })}</FormField>
            <FormField id="payee_type" label="Are you paid as" error={errors.payee_type}>
              <Choice id="payee_type" value={values.payee_type} onChange={(v) => set("payee_type", v)} options={[{ id: "individual", label: "An individual" }, { id: "business", label: "A company" }] as const} />
            </FormField>
            {values.payee_type === "business" ? (
              <FormField id="business_name" label="Company name" hint="The registered name." error={errors.business_name}>{text("business_name", { autoComplete: "organization" })}</FormField>
            ) : null}
            <FieldRow>
              <FormField id="email" label="Email" error={errors.email}>{text("email", { type: "email", autoComplete: "email" })}</FormField>
              <FormField id="phone" label="Phone" hint="With country code." error={errors.phone}>{text("phone", { type: "tel", autoComplete: "tel", placeholder: "+1 415 555 0100" })}</FormField>
            </FieldRow>
            <FormField id="country" label="Country" error={errors.country}>
              <CountryPicker id="country" value={values.country} countries={COUNTRIES} onChange={(v) => set("country", v)} invalid={!!errors.country} className={inputClass} />
            </FormField>
            <FormField id="address_line1" label="Street address" error={errors.address_line1}>{text("address_line1", { autoComplete: "address-line1" })}</FormField>
            <FormField id="address_line2" label="Apartment, unit" optional>{text("address_line2", { autoComplete: "address-line2" })}</FormField>
            <FormField id="city" label="City" error={errors.city}>{text("city", { autoComplete: "address-level2" })}</FormField>
            <FieldRow>
              <FormField id="region" label={addr.regionLabel} optional={!addr.regionRequired} error={errors.region}>{text("region", { autoComplete: "address-level1" })}</FormField>
              <FormField id="postal_code" label={addr.postcodeLabel} optional={!addr.postcodeRequired} error={errors.postal_code}>{text("postal_code", { autoComplete: "postal-code" })}</FormField>
            </FieldRow>
          </Section>

          <Section title="How you're paid">
            <FormField id="payment_method" label="Payment method" error={errors.payment_method}>
              <Choice id="payment_method" value={values.payment_method} onChange={(v) => set("payment_method", v)} options={[
                { id: "bank_transfer", label: "Bank transfer", hint: "To your bank account." },
                { id: "stripe", label: "Stripe", hint: "To your Stripe account." },
              ] as const} />
            </FormField>
            {values.payment_method === "stripe" ? (
              <FormField id="stripe_email" label="Stripe account email" error={errors.stripe_email}>{text("stripe_email", { type: "email", autoComplete: "email" })}</FormField>
            ) : null}
            {bank ? (
              <div className="grid gap-5 rounded-[14px] border border-[#3a251914] bg-[#f5efe4]/70 p-5">
                <FormField id="bank_country" label="Bank country" error={errors.bank_country}>
                  <CountryPicker id="bank_country" value={values.bank_country} countries={COUNTRIES} onChange={(v) => set("bank_country", v)} invalid={!!errors.bank_country} className={inputClass} />
                </FormField>
                <FormField id="account_currency" label="Currency the account receives" error={errors.account_currency}>
                  <Choice id="account_currency" value={values.account_currency} onChange={(v) => set("account_currency", v)} options={[{ id: "USD", label: "USD" }, { id: "NON_USD", label: "My local currency" }] as const} />
                </FormField>
                {values.account_currency === "NON_USD" ? (
                  <Tick id="fx_consent" checked={values.fx_consent} onChange={(v) => set("fx_consent", v)} error={errors.fx_consent}>
                    I'm OK receiving my USD payment converted to my local currency at the payment-day rate. Receiving bank and conversion fees are on my side.
                  </Tick>
                ) : null}
                <FormField id="holder_relation" label="Whose account is this?" error={errors.holder_relation}>
                  <Choice id="holder_relation" cols={3} value={values.holder_relation} onChange={(v) => set("holder_relation", v)} options={[
                    { id: "self", label: "Mine" }, { id: "company", label: "My company's" }, { id: "other", label: "Someone else's" },
                  ] as const} />
                </FormField>
                {values.holder_relation !== "self" ? (
                  <Tick id="holder_authorized" checked={values.holder_authorized} onChange={(v) => set("holder_authorized", v)} error={errors.holder_authorized}>
                    I authorise Kylon to send my payments to this account, and the account holder has agreed to receive them.
                  </Tick>
                ) : null}
                <FieldRow>
                  <FormField id="bank_account_holder" label="Account holder name" hint="Exactly as on the account." error={errors.bank_account_holder}>{text("bank_account_holder")}</FormField>
                  <FormField id="bank_name" label="Bank name" error={errors.bank_name}>{text("bank_name")}</FormField>
                </FieldRow>
                <FormField id="account_number" label={usesIban ? "IBAN" : "Account number"} error={errors.account_number}>{text("account_number", { autoComplete: "off", spellCheck: false })}</FormField>
                <FieldRow>
                  <FormField id="swift_bic" label="SWIFT / BIC" optional={isUS} error={errors.swift_bic}>{text("swift_bic", { autoComplete: "off", spellCheck: false, className: cn(inputClass, "uppercase") })}</FormField>
                  {rule.required || isUS ? (
                    <FormField id="local_code" label={rule.label} hint={rule.hint} error={errors.local_code}>{text("local_code", { autoComplete: "off", spellCheck: false })}</FormField>
                  ) : null}
                </FieldRow>
                {isUS ? (
                  <FormField id="account_type" label="Account type" error={errors.account_type}>
                    <Choice id="account_type" value={values.account_type} onChange={(v) => set("account_type", v)} options={[{ id: "checking", label: "Checking" }, { id: "savings", label: "Savings" }] as const} />
                  </FormField>
                ) : null}
              </div>
            ) : null}
            {pc && pc !== "US" ? (
              <Tick id="intl_transfer_ok" checked={values.intl_transfer_ok} onChange={(v) => set("intl_transfer_ok", v)} error={errors.intl_transfer_ok}>
                My account can receive international transfers.
              </Tick>
            ) : null}
          </Section>

          <Section title="Tax form" note="Upload the signed form that applies to you. You can also come back to this link and add it later.">
            <FormField id="tax_status" label="Which applies to you?" error={errors.tax_status}>
              <Choice id="tax_status" cols={3} value={values.tax_status} onChange={(v) => set("tax_status", v)} options={(Object.keys(TAX_FORMS) as TaxStatus[]).map((k) => ({ id: k, label: TAX_FORMS[k].label, hint: TAX_FORMS[k].who }))} />
            </FormField>
            {values.tax_status ? (
              <p className="text-body-sm text-muted-foreground">
                Download the blank <a className="underline" href={IRS_LINKS[values.tax_status as TaxStatus]} target="_blank" rel="noopener noreferrer">{TAX_FORMS[values.tax_status as TaxStatus].label} from the IRS</a>, fill it in and sign it, then upload it here.
              </p>
            ) : null}
            {values.tax_status === "us_person" ? (
              <FieldRow>
                <FormField id="us_tin_type" label="Taxpayer ID on your W-9" error={errors.us_tin_type}>
                  <Choice id="us_tin_type" value={values.us_tin_type} onChange={(v) => set("us_tin_type", v)} options={[{ id: "ssn", label: "SSN" }, { id: "ein", label: "EIN" }] as const} />
                </FormField>
                <FormField id="us_tin" label={values.us_tin_type === "ein" ? "EIN" : "SSN"} error={errors.us_tin}>{text("us_tin", { inputMode: "numeric", autoComplete: "off", placeholder: values.us_tin_type === "ein" ? "12-3456789" : "123-45-6789" })}</FormField>
              </FieldRow>
            ) : null}
            {values.tax_status === "non_us_individual" || values.tax_status === "non_us_business" ? (
              <div className="grid gap-5 rounded-[14px] border border-[#3a251914] bg-[#f5efe4]/70 p-5">
                <FieldRow>
                  <FormField id="residence_country" label="Country of residence for tax" error={errors.residence_country}>
                    <CountryPicker id="residence_country" value={values.residence_country} countries={COUNTRIES} onChange={(v) => set("residence_country", v)} invalid={!!errors.residence_country} className={inputClass} />
                  </FormField>
                  <FormField id="foreign_tin" label="Tax ID in that country" hint="As on line 6 of the form." error={errors.foreign_tin}>{text("foreign_tin", { autoComplete: "off" })}</FormField>
                </FieldRow>
                <FormField id="treaty_claim" label="Do you claim a tax treaty rate? (Part II)" error={errors.treaty_claim}>
                  <Choice id="treaty_claim" value={values.treaty_claim} onChange={(v) => set("treaty_claim", v)} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] as const} />
                </FormField>
                {values.treaty_claim === "yes" ? (
                  <FieldRow>
                    <FormField id="treaty_article" label="Treaty article" error={errors.treaty_article}>{text("treaty_article", { placeholder: "Article 12", autoComplete: "off" })}</FormField>
                    <FormField id="treaty_rate" label="Rate claimed on royalties (%)" error={errors.treaty_rate}>{text("treaty_rate", { inputMode: "decimal", placeholder: "0", autoComplete: "off" })}</FormField>
                  </FieldRow>
                ) : null}
              </div>
            ) : null}
            {values.tax_status ? (
              <FormField id="tax_signed_on" label="Date you signed the form" hint={values.tax_status !== "us_person" && values.tax_signed_on ? `Valid until ${taxExpiry(values.tax_status, values.tax_signed_on)}.` : undefined} error={errors.tax_signed_on}>
                {text("tax_signed_on", { type: "date" })}
              </FormField>
            ) : null}
            <FormField id="tax_file" label="Signed tax form" optional hint="PDF, JPG or PNG, up to 10 MB." error={errors.tax_file}>
              <Input id="tax_file" type="file" accept="application/pdf,image/jpeg,image/png" className={inputClass} onChange={(e) => { setTaxFile(e.target.files?.[0] ?? null); setErrors((p) => { const n = { ...p }; delete n.tax_file; return n; }); }} />
            </FormField>
          </Section>

          {serverError ? <p className="text-body-sm text-destructive" role="alert">{serverError}</p> : null}
          <Button type="submit" disabled={submitting} className="h-12 w-full rounded-[10px] bg-[#0d0c0b] text-[15px] hover:bg-[#2a2622]">
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            Send my details
          </Button>
          <p className="text-body-sm text-muted-foreground">Only the workspace team that handles payments can see your bank details. Questions? Reply to your approval email.</p>
        </form>
      </FormCard>
    </main>
  );
}
