"use client";

import { FlowNav, FormCard } from "@/components/flow-nav";
import { HeroArt } from "@/components/hero-art";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, Honeypot, inputClass, scrollToFirstError } from "@/components/form-bits";
import { normalizeHandle } from "@/lib/creator/constants";
import { emptyPostForm, validatePostForm, type FieldErrors, type PostFormValues } from "@/lib/creator/validation";
import { LangToggle } from "@/components/lang-toggle";
import { strings, trErrors, trMessage, useLang, withLang } from "@/lib/creator/i18n";

function PostForm() {
  const router = useRouter();
  const params = useSearchParams();
  const lang = useLang();
  const t = strings(lang);
  const [values, setValues] = useState<PostFormValues>(() => ({
    ...emptyPostForm,
    x_handle: normalizeHandle(params.get("handle") ?? ""),
  }));
  const [rawErrors, setErrors] = useState<FieldErrors>({});
  const errors = trErrors(rawErrors, lang);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const set = <K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (rawErrors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next; });
  };

  const text = (key: keyof PostFormValues, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={key}
      value={values[key]}
      onChange={(e) => set(key, e.target.value)}
      aria-invalid={errors[key] ? true : undefined}
      aria-describedby={errors[key] ? `${key}-error` : `${key}-hint`}
      className={inputClass}
      {...props}
    />
  );

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setServerError(null);
    const found = validatePostForm({ ...values, x_handle: normalizeHandle(values.x_handle) });
    if (Object.keys(found).length) {
      setErrors(found);
      scrollToFirstError(found);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/submissions/post", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await res.json().catch(() => ({}))) as { fields?: FieldErrors; message?: string };
      if (res.status === 422 && body.fields) {
        setErrors(body.fields);
        scrollToFirstError(body.fields);
        return;
      }
      if (!res.ok) {
        setServerError(body.message ? trMessage(body.message, lang) : t.genericError);
        return;
      }
      router.push(withLang(`/done?form=post&handle=${encodeURIComponent(normalizeHandle(values.x_handle))}`, lang) as never);
    } catch {
      setServerError(t.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[600px] px-4 pb-24 sm:px-5">
      <HeroArt className="mt-2 h-[120px] sm:h-[150px]" position="50% 30%" />
      <div className="flex justify-center pt-6 pb-6">
        <FlowNav current="post" handle={normalizeHandle(values.x_handle) || undefined} lang={lang} />
      </div>
      <FormCard title={t.postTitle} subtitle={t.postSubtitle} action={<LangToggle lang={lang} />}>
      <form onSubmit={onSubmit} noValidate className="relative grid gap-5">
        <Honeypot value={values.website} onChange={(v) => set("website", v)} />
        <FormField id="x_handle" label={t.xHandle} error={errors.x_handle}>
          {text("x_handle", { placeholder: "@yourhandle", autoComplete: "off" })}
        </FormField>
        <FormField id="post_url" label={t.postLink} error={errors.post_url}>
          {text("post_url", { type: "url", placeholder: "https://x.com/yourhandle/status/..." })}
        </FormField>
        <FormField id="notes" label={t.notes} optional optionalLabel={t.optional}>
          <Textarea id="notes" value={values.notes} onChange={(e) => set("notes", e.target.value)} rows={2} className="bg-white text-[15px]" />
        </FormField>
        {serverError ? <p className="text-body-sm text-destructive" role="alert">{serverError}</p> : null}
        <Button type="submit" disabled={submitting} className="h-12 w-full rounded-[10px] bg-[#0d0c0b] text-[15px] hover:bg-[#2a2622]">
          {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
          {t.submit}
        </Button>
      </form>
      </FormCard>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <PostForm />
    </Suspense>
  );
}
