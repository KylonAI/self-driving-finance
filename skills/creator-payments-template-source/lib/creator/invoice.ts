import { countryName, IBAN_COUNTRIES, localCodeRule } from "./constants";
import { paymentScopeText, type PaymentFormValues } from "./validation";

export const INVOICE_SOURCE_KEY = "creator-invoice-source";

export const BILL_TO = {
  name: process.env.NEXT_PUBLIC_BILL_TO_NAME || "Acme Corp.",
  lines: [
    process.env.NEXT_PUBLIC_BILL_TO_LINE1 || "100 Market Street, Ste 200",
    process.env.NEXT_PUBLIC_BILL_TO_LINE2 || "Wilmington, DE 19801",
    process.env.NEXT_PUBLIC_BILL_TO_LINE3 || "United States",
  ],
} as const;

export type InvoiceSource = Pick<
  PaymentFormValues,
  | "x_handle" | "full_name" | "email" | "agreed_fee_usd" | "address_line1" | "payment_method" | "bank_account_holder" | "bank_name"
  | "bank_country" | "account_number" | "swift_bic" | "local_code" | "stripe_link_deposit" | "paypal_invoice_url"
> & { payment_scope?: string; payment_scope_other?: string };

export interface InvoiceInput {
  number: string;
  issuedAt: Date; // moment the creator clicked Generate invoice
  description: string;
  amountUsd: number;
}

export function toInvoiceSource(v: PaymentFormValues): InvoiceSource {
  return {
    x_handle: v.x_handle, full_name: v.full_name, email: v.email, agreed_fee_usd: v.agreed_fee_usd, address_line1: v.address_line1,
    payment_method: v.payment_method, bank_account_holder: v.bank_account_holder, bank_name: v.bank_name,
    bank_country: v.bank_country, account_number: v.account_number, swift_bic: v.swift_bic,
    local_code: v.local_code, stripe_link_deposit: v.stripe_link_deposit,
    paypal_invoice_url: v.paypal_invoice_url,
    payment_scope: v.payment_scope, payment_scope_other: v.payment_scope_other,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function invoiceNumber(handle: string, at: Date): string {
  const slug = handle.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "CREATOR";
  const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
  return `INV-${stamp}-${slug}`;
}

function formatIssued(at: Date): string {
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${months[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`;
}

function money(n: number): string {
  return `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function downloadInvoicePdf(src: InvoiceSource, input: InvoiceInput): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const M = 56;
  const ink: [number, number, number] = [13, 12, 11];
  const muted: [number, number, number] = [96, 106, 108];
  const rule: [number, number, number] = [214, 205, 190];
  let y = 72;

  const label = (text: string, x: number, yy: number) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...muted);
    doc.text(text.toUpperCase(), x, yy, { charSpace: 0.6 });
  };
  const body = (lines: string[], x: number, yy: number, width: number): number => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...ink);
    let cy = yy;
    for (const line of lines.filter(Boolean)) {
      const wrapped = doc.splitTextToSize(line, width) as string[];
      doc.text(wrapped, x, cy);
      cy += wrapped.length * 14;
    }
    return cy;
  };

  // Header
  doc.setFont("helvetica", "bold"); doc.setFontSize(26); doc.setTextColor(...ink);
  doc.text("Invoice", M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5);
  const metaX = W - M;
  const dateText = formatIssued(input.issuedAt);
  const labelX = metaX - Math.max(doc.getTextWidth(input.number), doc.getTextWidth(dateText)) - 18;
  doc.setTextColor(...muted);
  doc.text("Invoice no.", labelX, y - 14, { align: "right" });
  doc.text("Date", labelX, y + 2, { align: "right" });
  doc.setTextColor(...ink);
  doc.text(input.number, metaX, y - 14, { align: "right" });
  doc.text(dateText, metaX, y + 2, { align: "right" });

  y += 28;
  doc.setDrawColor(...rule); doc.setLineWidth(0.8); doc.line(M, y, W - M, y);
  y += 28;

  // From / Bill to
  const colW = (W - 2 * M - 32) / 2;
  const fromX = M;
  const toX = M + colW + 32;
  label("From", fromX, y);
  label("Bill to", toX, y);
  const fromEnd = body([src.full_name, src.email], fromX, y + 16, colW);
  const toEnd = body([BILL_TO.name, ...BILL_TO.lines], toX, y + 16, colW);
  y = Math.max(fromEnd, toEnd) + 24;

  // Line items
  doc.setFillColor(245, 239, 228);
  doc.rect(M, y, W - 2 * M, 24, "F");
  label("Description", M + 12, y + 15);
  doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...muted);
  doc.text("AMOUNT", W - M - 12, y + 15, { align: "right" });
  y += 24 + 20;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...ink);
  const descLines = doc.splitTextToSize(input.description, W - 2 * M - 160) as string[];
  doc.text(descLines, M + 12, y);
  doc.text(money(input.amountUsd), W - M - 12, y, { align: "right" });
  y += descLines.length * 14 + 12;
  doc.setDrawColor(...rule); doc.line(M, y, W - M, y);
  y += 22;
  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("Total due", W - M - 170, y);
  doc.text(money(input.amountUsd), W - M - 12, y, { align: "right" });
  y += 40;

  // Payment details
  label("Payment details", M, y);
  y += 16;
  const rows: [string, string][] = [];
  if (src.payment_method === "bank_transfer") {
    const rule2 = localCodeRule(src.bank_country);
    rows.push(["Method", "International bank transfer"]);
    rows.push(["Account holder", src.bank_account_holder]);
    rows.push(["Bank", src.bank_name]);
    rows.push(["Bank country", countryName(src.bank_country)]);
    rows.push([IBAN_COUNTRIES.has(src.bank_country) ? "IBAN" : "Account number", src.account_number]);
    if (src.swift_bic) rows.push(["SWIFT / BIC", src.swift_bic.replace(/[\s-]/g, "").toUpperCase()]);
    if (src.local_code) rows.push([rule2.label, src.local_code]);
  } else if (src.payment_method === "stripe") {
    rows.push(["Method", "Stripe payment link"]);
    rows.push(["Link", src.stripe_link_deposit]);
  } else if (src.payment_method === "paypal") {
    rows.push(["Method", "PayPal invoice"]);
    rows.push(["Link", src.paypal_invoice_url ?? ""]);
  }
  doc.setFontSize(10.5);
  for (const [k, v] of rows) {
    if (!v) continue;
    doc.setFont("helvetica", "normal"); doc.setTextColor(...muted);
    doc.text(k, M, y);
    doc.setTextColor(...ink);
    const wrapped = doc.splitTextToSize(v, W - 2 * M - 140) as string[];
    doc.text(wrapped, M + 140, y);
    y += wrapped.length * 15;
  }

  doc.save(`${input.number}.pdf`);
}

export function invoiceDescription(source: Pick<InvoiceSource, "x_handle" | "payment_scope" | "payment_scope_other">): string {
  const scope = paymentScopeText(source.payment_scope, source.payment_scope_other);
  return `Sponsored content campaign${scope ? `: ${scope}` : ""}${source.x_handle ? ` (X: @${source.x_handle})` : ""}`;
}
