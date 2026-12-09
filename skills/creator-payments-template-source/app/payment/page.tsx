"use client";

import { FlowNav, FormCard } from "@/components/flow-nav";
import { HeroArt } from "@/components/hero-art";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldRow, FormField, Honeypot, inputClass, scrollToFirstError } from "@/components/form-bits";
import { COUNTRY_CODES, IBAN_COUNTRIES, localCodeRule, normalizeHandle } from "@/lib/creator/constants";
import { addressRules, emptyPaymentForm, validatePaymentForm, type FieldErrors, type PaymentFormValues } from "@/lib/creator/validation";
import { cn } from "@/lib/utils";
import { BILL_TO, INVOICE_SOURCE_KEY, downloadInvoicePdf, invoiceDescription, invoiceNumber, toInvoiceSource } from "@/lib/creator/invoice";
import { Checkbox } from "@/components/ui/checkbox";
import { CountryPicker } from "@/components/country-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LangToggle } from "@/components/lang-toggle";
import { countryNameIn, label as tl, localCodeText, strings, trErrors, trMessage, useLang, withLang, type Lang } from "@/lib/creator/i18n";

const countriesFor = (lang: Lang) => [...COUNTRY_CODES]
  .map((code) => ({ code, name: countryNameIn(code, lang) }))
  .sort((a, b) => a.name.localeCompare(b.name, lang));

function ChoiceGroup<T extends string>({ id, value, options, onChange, cols = 2, size = "md" }: {
  id: string;
  value: string;
  options: readonly { id: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  cols?: 2 | 3;
  size?: "md" | "sm";
}) {
  if (size === "sm") {
    return (
      <div id={id} role="radiogroup" className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.id)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[13px] font-medium text-[#0d0c0b] transition-colors",
                active ? "border-[#0d0c0b] bg-white" : "border-[#d9d2c3] bg-white/60 hover:bg-white",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div id={id} role="radiogroup" className={cn("grid grid-cols-1 gap-2", cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "rounded-[10px] border px-4 py-3 text-left transition-colors",
              active ? "border-[#0d0c0b] bg-white" : "border-[#d9d2c3] bg-white/60 hover:bg-white",
            )}
          >
            <span className="block text-[15px] font-medium text-[#0d0c0b]">{o.label}</span>
            {o.hint ? <span className="block text-[13px] text-muted-foreground">{o.hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function Consent({ id, checked, onChange, error, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; error?: string; children: React.ReactNode }) {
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

function BillTo({ title }: { title: string }) {
  return (
    <div className="rounded-[10px] border border-[#d9d2c3] bg-white px-4 py-3 text-[14px] leading-[1.55]">
      <p className="text-label-md text-[#0d0c0b]">{title}</p>
      <p className="mt-1 text-[#0d0c0b]">{BILL_TO.name}</p>
      {BILL_TO.lines.map((l) => <p key={l} className="text-muted-foreground">{l}</p>)}
      <p className="text-muted-foreground">{process.env.NEXT_PUBLIC_CREATOR_SUPPORT_EMAIL || "creators@acme.example"}</p>
    </div>
  );
}

function PaymentForm() {
  const router = useRouter();
  const params = useSearchParams();
  const lang = useLang();
  const t = strings(lang);
  const COUNTRIES = countriesFor(lang);
  const [values, setValues] = useState<PaymentFormValues>(() => ({
    ...emptyPaymentForm,
    payment_method: params.get("method") === "stripe" ? "stripe" : params.get("method") === "paypal" ? "paypal" : "bank_transfer",
    x_handle: normalizeHandle(params.get("handle") ?? ""),
  }));
  const [rawErrors, setErrors] = useState<FieldErrors>({});
  const errors = trErrors(rawErrors, lang);
  const [submitting, setSubmitting] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const set = <K extends keyof PaymentFormValues>(key: K, value: PaymentFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (rawErrors[key as string]) setErrors((prev) => { const next = { ...prev }; delete next[key as string]; return next; });
  };

  const text = (key: keyof PaymentFormValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={key}
      value={values[key] as string}
      onChange={(e) => set(key, e.target.value as never)}
      aria-invalid={errors[key] ? true : undefined}
      className={inputClass}
      {...props}
    />
  );

  const rule = { ...localCodeRule(values.bank_country), ...localCodeText(localCodeRule(values.bank_country), lang) };
  const addrRaw = addressRules(values.country);
  const addr = { ...addrRaw, regionLabel: tl(addrRaw.regionLabel, lang), postcodeLabel: tl(addrRaw.postcodeLabel, lang) };
  const usesIban = IBAN_COUNTRIES.has(values.bank_country);
  const isUS = values.bank_country === "US";

  const [generating, setGenerating] = useState(false);


  const methodName = values.payment_method === "bank_transfer" ? t.bankTransfer : values.payment_method === "stripe" ? t.stripe : values.payment_method === "paypal" ? t.paypal : "";
  const reviewRows: [string, string][] = ([
    [t.xHandle, values.x_handle ? `@${normalizeHandle(values.x_handle).replace(/^@/, "")}` : ""],
    [t.fullName, values.full_name],
    [t.email, values.email],
    [t.agreedAmountShort, values.agreed_fee_usd ? `$${Number(String(values.agreed_fee_usd).replace(/[,\s$]/g, "")).toLocaleString("en-US")} USD` : ""],
    [t.scopeShort, values.payment_scope === "other" ? values.payment_scope_other.trim() : values.payment_scope === "1_post" ? t.scope1Post : values.payment_scope === "1_quote" ? t.scope1Quote : values.payment_scope === "1_post_3_quotes" ? t.scope1Post3Quotes : ""],
    [t.paymentMethod, methodName],
    ...(values.payment_method === "bank_transfer" ? ([
      [t.account, values.payee_type === "business" ? t.business : values.payee_type === "individual" ? t.personal : ""],
      [t.companyName, values.payee_type === "business" ? values.business_name : ""],
      [t.holderName, values.bank_account_holder],
      [t.bankName, values.bank_name],
      [t.bankCountry, countryNameIn(values.bank_country, lang)],
      [t.accountReceives, values.account_currency === "USD" ? "USD" : values.account_currency === "NON_USD" ? t.otherCurrency : ""],
      [usesIban ? "IBAN" : t.accountNumber, values.account_number],
      ["SWIFT / BIC", values.swift_bic.replace(/[\s-]/g, "").toUpperCase()],
      [rule.label, values.local_code],
      [t.accountType, values.account_type === "checking" ? t.checking : values.account_type === "savings" ? t.savings : ""],
      [t.addressTitle, [values.address_line1, values.address_line2, values.city, values.region, values.postal_code, countryNameIn(values.country, lang)].filter(Boolean).join(", ")],
    ] as [string, string][]) : []),
    ...(values.payment_method === "stripe" ? ([[t.stripeLink, values.stripe_link_deposit]] as [string, string][]) : []),
    ...(values.payment_method === "paypal" ? ([[t.livingIn, countryNameIn(values.country, lang)], [t.paypalLink, values.paypal_invoice_url]] as [string, string][]) : []),
  ] as [string, string][]).filter(([label, v]) => label && v);

  async function onGenerateInvoice() {
    setServerError(null);
    const clean = { ...values, x_handle: normalizeHandle(values.x_handle), swift_bic: values.swift_bic.replace(/[\s-]/g, "").toUpperCase() };
    const found = validatePaymentForm(clean);
    if (Object.keys(found).length) {
      setErrors(found);
      scrollToFirstError(found);
      return;
    }
    setGenerating(true);
    try {
      const source = toInvoiceSource(clean);
      const issuedAt = new Date();
      await downloadInvoicePdf(source, {
        number: invoiceNumber(source.x_handle, issuedAt),
        issuedAt,
        description: invoiceDescription(source),
        amountUsd: Number(String(clean.agreed_fee_usd).replace(/[,\s$]/g, "")),
      });
    } finally {
      setGenerating(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setServerError(null);
    const found = validatePaymentForm({ ...values, x_handle: normalizeHandle(values.x_handle), swift_bic: values.swift_bic.replace(/[\s-]/g, "").toUpperCase() });
    if (Object.keys(found).length) {
      setErrors(found);
      scrollToFirstError(found);
      return;
    }
    setReviewOpen(true);
  }

  async function confirmSubmit() {
    setSubmitting(true);
    try {
      const res = await fetch("/api/submissions/payment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await res.json().catch(() => ({}))) as { fields?: FieldErrors; message?: string };
      if (res.status === 422 && body.fields) {
        setReviewOpen(false);
        setErrors(body.fields);
        scrollToFirstError(body.fields);
        return;
      }
      if (!res.ok) {
        setReviewOpen(false);
        setServerError(body.message ? trMessage(body.message, lang) : t.genericError);
        return;
      }
      if (values.payment_method === "bank_transfer") try {
        sessionStorage.setItem(INVOICE_SOURCE_KEY, JSON.stringify(toInvoiceSource({ ...values, x_handle: normalizeHandle(values.x_handle) })));
      } catch {
        // Storage can be blocked; the invoice button is simply hidden then.
      }
      router.push(withLang(`/done?form=payment&handle=${encodeURIComponent(normalizeHandle(values.x_handle))}`, lang) as never);
    } catch {
      setReviewOpen(false);
      setServerError(t.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[600px] px-4 pb-24 sm:px-5">
      <HeroArt className="mt-2 h-[120px] sm:h-[150px]" position="50% 30%" />
      <div className="flex justify-center pt-6 pb-6">
        <FlowNav current="payment" handle={normalizeHandle(values.x_handle) || undefined} lang={lang} />
      </div>
      <FormCard title={t.title} subtitle={t.subtitle} action={<LangToggle lang={lang} />}>
      <form onSubmit={onSubmit} noValidate className="relative grid gap-5">
        <Honeypot value={values.website} onChange={(v) => set("website", v)} />

        <FormField id="x_handle" label={t.xHandle} error={errors.x_handle}>
          {text("x_handle", { placeholder: "@yourhandle", autoComplete: "off" })}
        </FormField>
        <FormField id="payment_method" label={t.howPaid} error={errors.payment_method}>
          <div role="radiogroup" aria-label={t.methodAria} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {([
              { id: "bank_transfer", label: t.bankTransfer, hint: t.bankTransferHint },
              { id: "stripe", label: t.stripe, hint: t.stripeHint },
              { id: "paypal", label: t.paypal, hint: t.paypalHint },
            ] as const).map((m) => {
              const active = values.payment_method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set("payment_method", m.id)}
                  className={cn(
                    "rounded-[10px] border px-4 py-3 text-left transition-colors",
                    active ? "border-[#0d0c0b] bg-white" : "border-[#d9d2c3] bg-white/60 hover:bg-white",
                  )}
                >
                  <span className="block text-[15px] font-medium text-[#0d0c0b]">{m.label}</span>
                  <span className="block text-[13px] text-muted-foreground">{m.hint}</span>
                </button>
              );
            })}
          </div>
        </FormField>

        {values.payment_method === "stripe" ? (
          <div className="grid gap-5 rounded-[14px] border border-[#3a251914] bg-[#f5efe4]/70 p-5">
            <FormField
              id="stripe_link_deposit"
              label={t.stripeLink}
              hint={t.stripeLinkHint}
              error={errors.stripe_link_deposit}
            >
              {text("stripe_link_deposit", { type: "url", inputMode: "url", autoComplete: "off", spellCheck: false, placeholder: t.stripePlaceholder })}
            </FormField>
            <BillTo title={t.billTo} />
          </div>
        ) : null}

        {values.payment_method === "paypal" ? (
          <div className="grid gap-5 rounded-[14px] border border-[#3a251914] bg-[#f5efe4]/70 p-5">
            <FormField id="country" label={t.livingIn} error={errors.country}>
              <CountryPicker id="country" value={values.country} countries={COUNTRIES} onChange={(v) => set("country", v)} invalid={!!errors.country} className={inputClass} placeholder={t.countryPlaceholder} noMatch={t.noCountry} />
            </FormField>
            <FormField
              id="paypal_invoice_url"
              label={t.paypalLink}
              hint={t.paypalLinkHint}
              error={errors.paypal_invoice_url}
            >
              {text("paypal_invoice_url", { type: "url", inputMode: "url", autoComplete: "off", spellCheck: false, placeholder: t.paypalPlaceholder })}
            </FormField>
            <BillTo title={t.billTo} />
          </div>
        ) : null}

        {values.payment_method === "bank_transfer" ? (
          <div className="grid gap-5">
        <FormField id="full_name" label={t.fullName} error={errors.full_name}>
          {text("full_name", { autoComplete: "name" })}
        </FormField>
        <FormField id="email" label={t.contactEmail} hint={t.contactEmailHint} error={errors.email}>
          {text("email", { type: "email", autoComplete: "email", placeholder: "you@example.com" })}
        </FormField>


        <FormField id="agreed_fee_usd" label={t.agreedAmount} hint={t.agreedAmountHint} error={errors.agreed_fee_usd}>
          {text("agreed_fee_usd", { inputMode: "decimal", placeholder: "500", autoComplete: "off" })}
        </FormField>

        <FormField id="payment_scope" label={t.scopeLabel} error={errors.payment_scope}>
          <ChoiceGroup
            id="payment_scope_choices"
            size="sm"
            value={values.payment_scope}
            onChange={(v) => set("payment_scope", v)}
            options={[
              { id: "1_post", label: t.scope1Post },
              { id: "1_quote", label: t.scope1Quote },
              { id: "1_post_3_quotes", label: t.scope1Post3Quotes },
              { id: "other", label: t.scopeOther },
            ] as const}
          />
        </FormField>
        {values.payment_scope === "other" ? (
          <FormField id="payment_scope_other" label={t.scopeOtherLabel} error={errors.payment_scope_other}>
            {text("payment_scope_other", { placeholder: t.scopeOtherPlaceholder, autoComplete: "off", maxLength: 300 })}
          </FormField>
        ) : null}

          <div className="grid gap-5 rounded-[14px] border border-[#3a251914] bg-[#f5efe4]/70 p-5">
            <FormField id="bank_country" label={t.bankCountry} error={errors.bank_country}>
              <CountryPicker id="bank_country" value={values.bank_country} countries={COUNTRIES} onChange={(v) => { set("bank_country", v); if (!values.country) set("country", v); }} invalid={!!errors.bank_country} className={inputClass} placeholder={t.countryPlaceholder} noMatch={t.noCountry} />
            </FormField>
            <FormField id="account_currency" label={t.currency} hint={t.currencyHint} error={errors.account_currency}>
              <ChoiceGroup
                id="account_currency"
                value={values.account_currency}
                onChange={(v) => set("account_currency", v)}
                options={[
                  { id: "USD", label: "USD", hint: t.recommended },
                  { id: "NON_USD", label: t.notUsd, hint: t.notUsdHint },
                ] as const}
              />
            </FormField>
            {values.account_currency === "NON_USD" ? (
              <Consent id="fx_consent" checked={values.fx_consent} onChange={(v) => set("fx_consent", v)} error={errors.fx_consent}>
                {t.fxConsent}
              </Consent>
            ) : null}
            <FormField id="payee_type" label={t.payeeType} error={errors.payee_type}>
              <ChoiceGroup
                id="payee_type"
                value={values.payee_type}
                onChange={(v) => set("payee_type", v)}
                options={[
                  { id: "individual", label: t.personal, hint: t.personalHint },
                  { id: "business", label: t.business, hint: t.businessHint },
                ] as const}
              />
            </FormField>
            {values.payee_type === "business" ? (
              <FormField id="business_name" label={t.companyName} hint={t.companyNameHint} error={errors.business_name}>
                {text("business_name", { autoComplete: "organization" })}
              </FormField>
            ) : null}
            <FieldRow>
              <FormField id="bank_account_holder" label={t.holderName} hint={values.payee_type === "business" ? t.holderHintBusiness : t.holderHint} error={errors.bank_account_holder}>
                {text("bank_account_holder")}
              </FormField>
              <FormField id="bank_name" label={t.bankName} error={errors.bank_name}>{text("bank_name")}</FormField>
            </FieldRow>
            <FormField id="account_number" label={usesIban ? "IBAN" : t.accountNumber} error={errors.account_number}>
              {text("account_number", { autoComplete: "off", spellCheck: false })}
            </FormField>
            <FieldRow>
              <FormField id="swift_bic" label="SWIFT / BIC" optional={isUS} optionalLabel={t.optional} error={errors.swift_bic}>
                {text("swift_bic", { autoComplete: "off", spellCheck: false, className: cn(inputClass, "uppercase") })}
              </FormField>
              {rule.required || isUS ? (
                <FormField id="local_code" label={rule.label} error={errors.local_code}>
                  {text("local_code", { autoComplete: "off", spellCheck: false })}
                </FormField>
              ) : null}
            </FieldRow>
            {isUS ? (
              <FormField id="account_type" label={t.accountType} error={errors.account_type}>
                <ChoiceGroup
                  id="account_type"
                  value={values.account_type}
                  onChange={(v) => set("account_type", v)}
                  options={[
                    { id: "checking", label: t.checking },
                    { id: "savings", label: t.savings },
                  ] as const}
                />
              </FormField>
            ) : null}
            <div className="mt-1 grid gap-5 border-t border-[#e6dfd1] pt-6">
              <p className="text-[16px] font-semibold text-[#0d0c0b]">
                {t.addressTitle}
                <span className="mt-1 block text-body-sm font-normal text-muted-foreground">
                  {values.payee_type === "business" ? t.addressBusiness : t.addressPersonal} {t.addressNote}
                </span>
              </p>
              <FormField id="country" label={t.country} error={errors.country}>
                <CountryPicker id="country" value={values.country} countries={COUNTRIES} onChange={(v) => set("country", v)} invalid={!!errors.country} className={inputClass} placeholder={t.countryPlaceholder} noMatch={t.noCountry} />
              </FormField>
              <FormField id="address_line1" label={t.street} error={errors.address_line1}>
                {text("address_line1", { autoComplete: "address-line1", placeholder: t.streetPlaceholder })}
              </FormField>
              <FormField id="address_line2" label={t.unit} optional optionalLabel={t.optional}>
                {text("address_line2", { autoComplete: "address-line2" })}
              </FormField>
              <FormField id="city" label={t.city} error={errors.city}>
                {text("city", { autoComplete: "address-level2" })}
              </FormField>
              <FieldRow>
                <FormField id="region" label={addr.regionLabel} optional={!addr.regionRequired} optionalLabel={t.optional} error={errors.region}>
                  {text("region", { autoComplete: "address-level1" })}
                </FormField>
                <FormField id="postal_code" label={addr.postcodeLabel} optional={!addr.postcodeRequired} optionalLabel={t.optional} error={errors.postal_code}>
                  {text("postal_code", { autoComplete: "postal-code" })}
                </FormField>
              </FieldRow>
            </div>
          </div>
          </div>
        ) : null}

        <FormField id="notes" label={t.notes} optional optionalLabel={t.optional}>
          <Textarea id="notes" value={values.notes} onChange={(e) => set("notes", e.target.value)} rows={2} className="bg-white text-[15px]" />
        </FormField>

        {serverError ? <p className="text-body-sm text-destructive" role="alert">{serverError}</p> : null}
        <div className={cn("grid gap-3", values.payment_method === "bank_transfer" && "sm:grid-cols-2")}>
          <Button type="submit" disabled={submitting} className="h-12 w-full rounded-[10px] bg-[#0d0c0b] text-[15px] hover:bg-[#2a2622]">
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {t.submit}
          </Button>
          {values.payment_method === "bank_transfer" ? (
          <Button type="button" variant="outline" onClick={onGenerateInvoice} disabled={generating} className="h-12 w-full rounded-[10px] border-[#d9d2c3] bg-white text-[15px] text-[#0d0c0b] hover:bg-[#f6f2ea]">
            {generating ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
            {t.generateInvoice}
          </Button>
          ) : null}
        </div>
      </form>
      </FormCard>
      <Dialog open={reviewOpen} onOpenChange={(o) => { if (!submitting) setReviewOpen(o); }}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>{t.reviewTitle}</DialogTitle>
            <DialogDescription>{t.reviewDesc}</DialogDescription>
          </DialogHeader>
          <dl className="divide-y divide-[#ece6da] rounded-[10px] border border-[#e6dfd1] bg-[#fbf9f4] text-[14px]">
            {reviewRows.map(([label, v]) => (
              <div key={label} className="grid grid-cols-[150px_1fr] gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words font-medium text-[#0d0c0b]">{v}</dd>
              </div>
            ))}
          </dl>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setReviewOpen(false)} disabled={submitting} className="h-11 rounded-[10px]">{t.edit}</Button>
            <Button type="button" onClick={confirmSubmit} disabled={submitting} className="h-11 rounded-[10px] bg-[#0d0c0b] hover:bg-[#2a2622]">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {t.confirmSubmit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <PaymentForm />
    </Suspense>
  );
}
