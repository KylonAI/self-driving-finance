"use client";

import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function FormSection({ step, title, description, children }: { step: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-[color:var(--line-soft)] py-9 md:grid-cols-[220px_1fr] md:gap-10">
      <div>
        <p className="font-mono text-[12px] tracking-wide text-[#3a4a4e]">{step}</p>
        <h2 className="mt-1 text-headline-sm">{title}</h2>
        {description ? <p className="mt-2 text-body-md text-muted-foreground">{description}</p> : null}
      </div>
      <div className="grid gap-5">{children}</div>
    </section>
  );
}

export function FieldRow({ children, cols = 2 }: { children: ReactNode; cols?: 1 | 2 | 3 }) {
  return (
    <div className={cn("grid gap-5", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-3")}>{children}</div>
  );
}

export function FormField({
  id,
  label,
  hint,
  error,
  optional,
  optionalLabel = "optional",
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  optionalLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5" data-field={id}>
      <Label htmlFor={id} className="text-label-md">
        {label}
        {optional ? <span className="ml-1.5 font-normal text-tertiary-foreground">{optionalLabel}</span> : null}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-body-sm text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-body-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label htmlFor="website">Website</label>
      <input id="website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function scrollToFirstError(errors: Record<string, string>) {
  const first = Object.keys(errors)[0];
  if (!first) return;
  const el = document.querySelector(`[data-field="${first}"]`);
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export const inputClass = "h-11 rounded-[10px] border-[#3a251929] bg-white text-[15px] shadow-none";
