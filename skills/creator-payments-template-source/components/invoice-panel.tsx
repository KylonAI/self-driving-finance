"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { strings, type Lang } from "@/lib/creator/i18n";
import { INVOICE_SOURCE_KEY, downloadInvoicePdf, invoiceDescription, invoiceNumber, type InvoiceSource } from "@/lib/creator/invoice";

export function InvoicePanel({ lang = "en" }: { lang?: Lang }) {
  const t = strings(lang);
  const [source, setSource] = useState<InvoiceSource | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(INVOICE_SOURCE_KEY);
      if (raw) setSource(JSON.parse(raw) as InvoiceSource);
    } catch {
      setSource(null);
    }
  }, []);

  const amount = Number(String(source?.agreed_fee_usd ?? "").replace(/[,\s$]/g, ""));
  if (!source || source.payment_method === "paypal" || !Number.isFinite(amount) || amount <= 0) return null;

  async function onGenerate() {
    if (!source) return;
    setBusy(true);
    try {
      const issuedAt = new Date();
      await downloadInvoicePdf(source, {
        number: invoiceNumber(source.x_handle, issuedAt),
        issuedAt,
        description: invoiceDescription(source),
        amountUsd: amount,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <Button type="button" onClick={onGenerate} disabled={busy} className="h-11 rounded-[10px] bg-[#0d0c0b] px-6 text-[15px] hover:bg-[#2a2622]">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
        {t.generateInvoice}
      </Button>
      <p className="text-[13px] text-[#4c5f63]">{t.invoiceNote}</p>
    </div>
  );
}
