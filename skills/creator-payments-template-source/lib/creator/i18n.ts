"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { LocalCodeRule } from "./constants";

// Creator-facing pages support English (default) and Japanese via ?lang=ja, so a shared link opens in the chosen language.
export type Lang = "en" | "ja";

export function useLang(): Lang {
  const params = useSearchParams();
  const lang: Lang = params.get("lang") === "ja" ? "ja" : "en";
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return lang;
}

export function useSetLang() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (next: Lang) => {
    const q = new URLSearchParams(params.toString());
    if (next === "ja") q.set("lang", "ja");
    else q.delete("lang");
    const qs = q.toString();
    router.replace((qs ? `${pathname}?${qs}` : pathname) as never, { scroll: false });
  };
}

export function withLang(href: string, lang: Lang): string {
  if (lang !== "ja") return href;
  return `${href}${href.includes("?") ? "&" : "?"}lang=ja`;
}

export function countryNameIn(code: string | null | undefined, lang: Lang): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

const EN = {
  navPayment: "Payment details",
  navPost: "Submit your post",
  title: "Payment details",
  subtitle: "Tell us where to send your payment.",
  optional: "optional",
  xHandle: "X handle",
  fullName: "Full name",
  contactEmail: "Contact email",
  contactEmailHint: "If anything goes wrong with your payment, this is how we reach you. Please make sure it's correct.",
  confirmEmail: "Confirm contact email",
  agreedAmount: "Agreed amount (USD)",
  agreedAmountHint: "The total fee for this collaboration, as agreed with Kylon.",
  scopeLabel: "What this payment covers",
  scope1Post: "1 post",
  scope1Quote: "1 quote",
  scope1Post3Quotes: "1 post + 3 quotes",
  scopeOther: "Other",
  scopeOtherLabel: "Describe what this payment covers",
  scopeOtherPlaceholder: "e.g. 1 video + 2 posts",
  scopeShort: "Covers",
  howPaid: "How do you want to be paid?",
  methodAria: "Payment method",
  bankTransfer: "Bank transfer",
  bankTransferHint: "Wise accounts work too",
  stripe: "Stripe",
  stripeHint: "Send us a Stripe link",
  stripeLink: "Stripe link",
  stripeLinkHint: "Paste your Stripe payment link or invoice link for the agreed amount in USD. If it's an invoice, bill it to the company below. We pay it by card.",
  stripePlaceholder: "https://buy.stripe.com/... or https://invoice.stripe.com/...",
  paypal: "PayPal",
  paypalHint: "For creators in India",
  paypalLink: "PayPal invoice link",
  paypalLinkHint: "In PayPal, go to Invoicing, create an invoice for the agreed amount in USD, bill it to the company below, and paste the invoice link here. We pay it by card, no PayPal account needed on our side. A paypal.me link won't work.",
  paypalPlaceholder: "https://www.paypal.com/invoice/p/#...",
  livingIn: "Country you live in",
  billTo: "Bill the invoice to",
  bankCountry: "Bank country",
  currency: "Currency your account receives",
  currencyHint: "USD is fastest and keeps the full agreed amount.",
  recommended: "Recommended",
  notUsd: "Not USD",
  notUsdHint: "Paid in your local currency",
  fxConsent: "I'm OK receiving the agreed USD amount converted to my local currency at the payment-day rate. Receiving bank and conversion fees are on my side.",
  payeeType: "Personal or business account?",
  personal: "Personal",
  personalHint: "In your own name",
  business: "Business",
  businessHint: "In a company's name",
  companyName: "Registered company name",
  companyNameHint: "The full legal name, exactly as on the company registration.",
  holderName: "Account holder name",
  holderHintBusiness: "Exactly as your bank shows it. Usually the company name.",
  holderHint: "Exactly as your bank shows it.",
  bankName: "Bank name",
  accountNumber: "Account number",
  accountType: "Account type",
  checking: "Checking",
  savings: "Savings",
  addressTitle: "Account holder's address",
  addressBusiness: "The company's registered address.",
  addressPersonal: "Where you live.",
  addressNote: "Required for international bank transfers. No P.O. boxes.",
  country: "Country",
  street: "Street address",
  streetPlaceholder: "123 Main St",
  unit: "Apt, suite, unit",
  city: "City",
  notes: "Notes",
  submit: "Submit",
  generateInvoice: "Generate invoice",
  reviewTitle: "Check your details",
  reviewDesc: "We'll pay exactly what you entered here. Please make sure everything matches your bank.",
  edit: "Edit",
  confirmSubmit: "Confirm and submit",
  email: "Email",
  agreedAmountShort: "Agreed amount",
  paymentMethod: "Payment method",
  account: "Account",
  accountReceives: "Account receives",
  otherCurrency: "Another currency (converted at payment-day rate)",
  genericError: "Something went wrong. Please try again.",
  networkError: "We could not reach the server. Check your connection and try again.",
  countryPlaceholder: "Type to search a country",
  noCountry: (q: string) => `No country matches “${q}”`,
  doneTitlePayment: "Payment details received.",
  doneTitlePost: "Post received.",
  doneBodyPayment: "Thanks. If anything is missing, the person you've been talking to at Kylon will reach out.",
  doneBodyPost: "Thanks for working with us. We'll take it from here.",
  donePosted: "Already posted? Submit it",
  doneBack: "Back to the portal",
  invoiceNote: "Downloads a PDF with your amount and payment details.",
  postTitle: "Submit your post",
  postSubtitle: "Paste the link once your post is live.",
  postLink: "Post link",
};

export type Strings = typeof EN;

const JA: Strings = {
  navPayment: "お支払い情報",
  navPost: "投稿を提出",
  title: "お支払い情報",
  subtitle: "報酬のお振込先をご入力ください。",
  optional: "任意",
  xHandle: "X のユーザー名",
  fullName: "氏名",
  contactEmail: "連絡先メールアドレス",
  contactEmailHint: "お支払いで問題があった場合は、このアドレスにご連絡します。お間違いのないようご確認ください。",
  confirmEmail: "連絡先メールアドレス（確認用）",
  agreedAmount: "合意金額（USD）",
  agreedAmountHint: "Kylon と合意した今回の報酬の総額です。",
  scopeLabel: "今回のお支払いの対象",
  scope1Post: "投稿 1 件",
  scope1Quote: "引用 1 件",
  scope1Post3Quotes: "投稿 1 件＋引用 3 件",
  scopeOther: "その他",
  scopeOtherLabel: "お支払いの対象をご記入ください",
  scopeOtherPlaceholder: "例：動画 1 本＋投稿 2 件",
  scopeShort: "対象",
  howPaid: "受け取り方法",
  methodAria: "受け取り方法",
  bankTransfer: "銀行振込",
  bankTransferHint: "Wise の口座も使えます",
  stripe: "Stripe",
  stripeHint: "Stripe のリンクを送る",
  stripeLink: "Stripe リンク",
  stripeLinkHint: "合意金額（USD）の Stripe 支払いリンクまたは請求書リンクを貼り付けてください。請求書の場合は、宛先を下記の会社にしてください。お支払いはカードで行います。",
  stripePlaceholder: "https://buy.stripe.com/... または https://invoice.stripe.com/...",
  paypal: "PayPal",
  paypalHint: "インド在住のクリエイター向け",
  paypalLink: "PayPal 請求書リンク",
  paypalLinkHint: "PayPal の「請求書」で合意金額（USD）の請求書を作成し、宛先を下記の会社にして、そのリンクを貼り付けてください。お支払いはカードで行います。paypal.me のリンクは使えません。",
  paypalPlaceholder: "https://www.paypal.com/invoice/p/#...",
  livingIn: "お住まいの国",
  billTo: "請求書の宛先",
  bankCountry: "口座のある国",
  currency: "口座の受取通貨",
  currencyHint: "USD での受け取りが最も早く、合意金額をそのまま受け取れます。",
  recommended: "おすすめ",
  notUsd: "USD 以外",
  notUsdHint: "現地通貨で受け取る",
  fxConsent: "合意した USD 金額を、支払日のレートで現地通貨に換算して受け取ることに同意します。受取銀行の手数料と為替手数料は自己負担となります。",
  payeeType: "口座の名義",
  personal: "個人",
  personalHint: "ご本人名義の口座",
  business: "法人",
  businessHint: "会社名義の口座",
  companyName: "登記上の会社名",
  companyNameHint: "会社登記と同じ正式名称をご入力ください。",
  holderName: "口座名義",
  holderHintBusiness: "銀行に登録されている表記どおり、ローマ字でご入力ください。通常は会社名です。",
  holderHint: "銀行に登録されている表記どおり、ローマ字でご入力ください。",
  bankName: "銀行名",
  accountNumber: "口座番号",
  accountType: "口座種別",
  checking: "当座（Checking）",
  savings: "普通（Savings）",
  addressTitle: "口座名義人の住所",
  addressBusiness: "会社の登記住所をご入力ください。",
  addressPersonal: "お住まいの住所をご入力ください。",
  addressNote: "海外送金に必要な情報です。ローマ字でご入力ください。私書箱は使えません。",
  country: "国",
  street: "番地・町名",
  streetPlaceholder: "1-2-3 Marunouchi",
  unit: "建物名・部屋番号",
  city: "市区町村",
  notes: "備考",
  submit: "送信",
  generateInvoice: "請求書を作成",
  reviewTitle: "入力内容の確認",
  reviewDesc: "ご入力いただいた内容どおりにお支払いします。銀行の登録情報と一致しているかご確認ください。",
  edit: "修正する",
  confirmSubmit: "確定して送信",
  email: "メールアドレス",
  agreedAmountShort: "合意金額",
  paymentMethod: "受け取り方法",
  account: "口座",
  accountReceives: "受取通貨",
  otherCurrency: "その他の通貨（支払日のレートで換算）",
  genericError: "エラーが発生しました。もう一度お試しください。",
  networkError: "サーバーに接続できませんでした。通信環境をご確認のうえ、もう一度お試しください。",
  countryPlaceholder: "国名を入力して検索",
  noCountry: (q: string) => `「${q}」に一致する国はありません`,
  doneTitlePayment: "お支払い情報を受け付けました。",
  doneTitlePost: "投稿を受け付けました。",
  doneBodyPayment: "ありがとうございます。不足している情報があれば、Kylon の担当者からご連絡します。",
  doneBodyPost: "ご協力ありがとうございます。この後の対応は私たちで進めます。",
  donePosted: "投稿済みの方はこちらから提出",
  doneBack: "ポータルに戻る",
  invoiceNote: "金額とお支払い情報を記載した PDF をダウンロードします。",
  postTitle: "投稿を提出",
  postSubtitle: "投稿が公開されたら、リンクを貼り付けてください。",
  postLink: "投稿のリンク",
};

export function strings(lang: Lang): Strings {
  return lang === "ja" ? JA : EN;
}

// Labels shared by local bank codes and address fields; also used to translate "Enter your/the <label>." errors.
const LABEL_JA: Record<string, string> = {
  "ABA routing number": "ABA ルーティング番号",
  "IFSC code": "IFSC コード",
  "Sort code": "ソートコード",
  BSB: "BSB コード",
  "Transit and institution number": "支店番号・金融機関番号",
  "Bank routing number": "銀行ルーティング番号",
  "Bank and branch code": "銀行コード・支店コード",
  "Bank code and branch code": "銀行コード・支店コード",
  "Local bank or branch code": "銀行コード・支店コード",
  "ZIP code": "ZIP コード",
  Postcode: "郵便番号",
  "PIN code": "郵便番号（PIN コード）",
  "Postal code": "郵便番号",
  State: "州",
  Province: "州",
  "State / Province": "都道府県・州",
};

const HINT_JA: Record<string, string> = {
  "9 digits. Use the ACH routing number if your bank lists both ACH and wire.": "9 桁です。ACH と電信送金の番号が両方ある場合は、ACH の番号をご入力ください。",
  "11 characters, for example HDFC0001234.": "11 文字です（例：HDFC0001234）。",
  "6 digits, for example 40-47-84.": "6 桁です（例：40-47-84）。",
  "6 digits, for example 062-000.": "6 桁です（例：062-000）。",
  "5-digit transit + 3-digit institution, for example 12345-003.": "支店番号 5 桁と金融機関番号 3 桁です（例：12345-003）。",
  "9 digits, shown on your cheque book or bank app.": "9 桁です。小切手帳や銀行アプリに記載されています。",
  "First 6 digits of your account number.": "口座番号の最初の 6 桁です。",
  "4-digit bank code + 3-digit branch code.": "銀行コード 4 桁と支店コード 3 桁です。",
  "3-digit bank code + 3-digit branch code.": "銀行コード 3 桁と支店コード 3 桁です。",
  "Optional. Add it if your bank shows one.": "任意です。銀行で確認できる場合はご入力ください。",
  "ZIP codes are 5 digits, for example 94303.": "ZIP コードは 5 桁です（例：94303）。",
  "Indonesian postal codes are 5 digits, for example 10110.": "インドネシアの郵便番号は 5 桁です（例：10110）。",
  "Canadian postal codes look like K1A 0B1.": "カナダの郵便番号は K1A 0B1 の形式です。",
  "UK postcodes look like SW1A 1AA.": "英国の郵便番号は SW1A 1AA の形式です。",
  "Australian postcodes are 4 digits.": "オーストラリアの郵便番号は 4 桁です。",
  "PIN codes are 6 digits.": "PIN コードは 6 桁です。",
  "Singapore postal codes are 6 digits.": "シンガポールの郵便番号は 6 桁です。",
  "Postal codes in Germany are 5 digits.": "ドイツの郵便番号は 5 桁です。",
  "Postal codes in France are 5 digits.": "フランスの郵便番号は 5 桁です。",
  "Japanese postal codes look like 100-0001.": "日本の郵便番号は 100-0001 の形式です。",
};

export function label(text: string, lang: Lang): string {
  return lang === "ja" ? LABEL_JA[text] ?? text : text;
}

export function localCodeText(rule: LocalCodeRule, lang: Lang) {
  if (lang !== "ja") return { label: rule.label, hint: rule.hint };
  return { label: LABEL_JA[rule.label] ?? rule.label, hint: HINT_JA[rule.hint] ?? rule.hint };
}

const ERROR_JA: Record<string, string> = {
  "Enter your X handle, for example @yourbrand.": "X のユーザー名をご入力ください（例：@yourbrand）。",
  "Enter your full name.": "氏名をご入力ください。",
  "Enter a valid email address.": "正しいメールアドレスをご入力ください。",
  "The two emails don't match.": "メールアドレスが一致しません。",
  "Enter the agreed amount in USD.": "合意金額を USD でご入力ください。",
  "Choose what this payment covers.": "今回のお支払いの対象をお選びください。",
  "Describe what this payment covers.": "お支払いの対象をご記入ください。",
  "Choose the country of this address.": "住所の国を選んでください。",
  "Choose personal or business.": "個人か法人かを選んでください。",
  "Enter the company's registered name.": "登記上の会社名をご入力ください。",
  "Choose the currency your account receives.": "口座の受取通貨を選んでください。",
  "Please tick this box so we can pay a non-USD account.": "USD 以外の口座へお支払いするには、こちらにチェックを入れてください。",
  "Enter the name exactly as it appears on the bank account.": "銀行口座に登録されている名義どおりにご入力ください。",
  "Enter your bank's name.": "銀行名をご入力ください。",
  "Choose the country where the bank account is held.": "口座のある国を選んでください。",
  "Enter your IBAN.": "IBAN をご入力ください。",
  "Enter your account number.": "口座番号をご入力ください。",
  "That IBAN does not look right. Copy it from your bank app.": "IBAN の形式が正しくないようです。銀行アプリからコピーしてください。",
  "SWIFT/BIC codes are 8 or 11 characters, for example CMFGUS33.": "SWIFT/BIC コードは 8 文字または 11 文字です（例：CMFGUS33）。",
  "Enter your bank's SWIFT/BIC code.": "銀行の SWIFT/BIC コードをご入力ください。",
  "Choose checking or savings.": "当座か普通かを選んでください。",
  "Enter the street address.": "番地・町名をご入力ください。",
  "Banks need a street address, not a P.O. box.": "私書箱ではなく、実際の住所をご入力ください。",
  "Enter the city.": "市区町村をご入力ください。",
  "Paste a Stripe payment link or invoice link (https://buy.stripe.com/... or https://invoice.stripe.com/...).": "Stripe の支払いリンクまたは請求書リンクを貼り付けてください（https://buy.stripe.com/... または https://invoice.stripe.com/...）。",
  "PayPal is no longer available. Please choose bank transfer or Stripe.": "PayPal はご利用いただけなくなりました。銀行振込または Stripe を選んでください。",
  "For creators in India we pay by PayPal invoice. Please choose PayPal.": "インド在住のクリエイターへのお支払いは PayPal 請求書で行います。PayPal を選んでください。",
  "PayPal is only for creators based in India. Please choose bank transfer or Stripe.": "PayPal はインド在住のクリエイターのみご利用いただけます。銀行振込または Stripe を選んでください。",
  "Paste the PayPal invoice link (https://www.paypal.com/invoice/p/#...), not a paypal.me link.": "PayPal の請求書リンク（https://www.paypal.com/invoice/p/#...）を貼り付けてください。paypal.me のリンクは使えません。",
  "Choose how you want to be paid.": "受け取り方法を選んでください。",
  "Too many submissions. Try again in a few minutes.": "送信回数が上限に達しました。数分後にもう一度お試しください。",
  "We could not save your details. Please try again.": "入力内容を保存できませんでした。もう一度お試しください。",
  "We could not save your post. Please try again.": "投稿を保存できませんでした。もう一度お試しください。",
  "Paste the full link to the post, for example https://x.com/you/status/123.": "投稿のリンクをすべて貼り付けてください（例：https://x.com/you/status/123）。",
  "Use the date picker.": "日付は選択欄から選んでください。",
  "This must be a Stripe link.": "Stripe のリンクをご入力ください。",
};

const LABEL_BY_LOWER = Object.fromEntries(Object.entries(LABEL_JA).map(([k, v]) => [k.toLowerCase(), v]));

// Validation runs in English on both client and server; Japanese viewers see the same messages translated here.
export function trMessage(msg: string, lang: Lang): string {
  if (lang !== "ja" || !msg) return msg;
  if (ERROR_JA[msg]) return ERROR_JA[msg];
  if (HINT_JA[msg]) return HINT_JA[msg];
  const m = /^Enter (?:your|the) (.+)\.$/.exec(msg);
  if (m) {
    const ja = LABEL_JA[m[1]] ?? LABEL_BY_LOWER[m[1].toLowerCase()];
    if (ja) return `${ja}をご入力ください。`;
  }
  return msg;
}

export function trErrors(errors: Record<string, string>, lang: Lang): Record<string, string> {
  if (lang !== "ja") return errors;
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, trMessage(v, lang)]));
}
