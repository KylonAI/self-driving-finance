// Shared by the creator forms (browser) and the submission APIs (server).

export const COUNTRY_CODES = [
  "AE","AR","AT","AU","BD","BE","BG","BR","CA","CH","CL","CN","CO","CY","CZ","DE","DK","EE","EG","ES",
  "FI","FR","GB","GH","GR","HK","HR","HU","ID","IE","IL","IN","IS","IT","JP","KE","KR","LK","LT","LU",
  "LV","MA","MT","MX","MY","NG","NL","NO","NP","NZ","PE","PH","PK","PL","PT","RO","RS","SA","SE","SG",
  "SI","SK","TH","TR","TW","UA","US","VN","ZA",
] as const;

export type CountryCode = (typeof COUNTRY_CODES)[number];

// Countries whose bank accounts are addressed by IBAN for incoming international transfers.
export const IBAN_COUNTRIES = new Set<string>([
  "AE","AT","BE","BG","CH","CY","CZ","DE","DK","EE","EG","ES","FI","FR","GB","GR","HR","HU","IE","IL",
  "IS","IT","LT","LU","LV","MT","NL","NO","PK","PL","PT","RO","RS","SA","SE","SI","SK","TR","UA",
]);

export type LocalCodeType =
  | "aba_routing"
  | "ifsc"
  | "sort_code"
  | "bsb"
  | "transit_institution"
  | "routing_number"
  | "bank_code";

export interface LocalCodeRule {
  type: LocalCodeType;
  label: string;
  hint: string;
  required: boolean;
  pattern?: RegExp;
}

// Domestic routing codes our payout providers ask for, by bank country.
export const LOCAL_CODE_RULES: Record<string, LocalCodeRule> = {
  US: { type: "aba_routing", label: "ABA routing number", hint: "9 digits. Use the ACH routing number if your bank lists both ACH and wire.", required: true, pattern: /^\d{9}$/ },
  IN: { type: "ifsc", label: "IFSC code", hint: "11 characters, for example HDFC0001234.", required: true, pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/ },
  GB: { type: "sort_code", label: "Sort code", hint: "6 digits, for example 40-47-84.", required: true, pattern: /^\d{6}$/ },
  AU: { type: "bsb", label: "BSB", hint: "6 digits, for example 062-000.", required: true, pattern: /^\d{6}$/ },
  CA: { type: "transit_institution", label: "Transit and institution number", hint: "5-digit transit + 3-digit institution, for example 12345-003.", required: true, pattern: /^\d{8}$/ },
  BD: { type: "routing_number", label: "Bank routing number", hint: "9 digits, shown on your cheque book or bank app.", required: true, pattern: /^\d{9}$/ },
  NZ: { type: "bank_code", label: "Bank and branch code", hint: "First 6 digits of your account number.", required: false },
  JP: { type: "bank_code", label: "Bank and branch code", hint: "4-digit bank code + 3-digit branch code.", required: false },
  HK: { type: "bank_code", label: "Bank code and branch code", hint: "3-digit bank code + 3-digit branch code.", required: false },
  SG: { type: "bank_code", label: "Bank code and branch code", hint: "4-digit bank code + 3-digit branch code.", required: false },
};

export const DEFAULT_LOCAL_CODE_RULE: LocalCodeRule = {
  type: "bank_code",
  label: "Local bank or branch code",
  hint: "Optional. Add it if your bank shows one.",
  required: false,
};

// Countries where payout providers require a beneficiary phone number.
export const PHONE_REQUIRED_COUNTRIES = new Set<string>(["IN", "BD", "PK", "NP", "LK", "CN"]);

export const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "JPY", "HKD", "BDT", "PKR", "PHP", "IDR", "MYR", "NGN", "KES", "BRL", "MXN", "CHF", "SEK", "NOK", "DKK", "PLN", "AED", "OTHER"] as const;

export const PAYMENT_STATUS_OPTIONS = [
  // Six-step flow. "new" keeps its id but shows as Submitted.
  { id: "new", label: "Submitted", color: "blue" },
  { id: "checking", label: "Checking", color: "amber" },
  { id: "needs_fix", label: "Needs fix", color: "rose" },
  { id: "verified", label: "Verified", color: "purple" },
  { id: "approved", label: "Approved", color: "purple" },
  { id: "payment_requested", label: "Payment requested", color: "amber" },
  { id: "deposit_paid", label: "50% paid", color: "amber" },
  { id: "paid_in_full", label: "Paid", color: "green" },
  { id: "confirmed", label: "Confirmed", color: "green" },
  { id: "superseded", label: "Superseded", color: "gray" },
] as const;

export const POST_STATUS_OPTIONS = [
  { id: "new", label: "New", color: "blue" },
  { id: "verified", label: "Verified live", color: "purple" },
  { id: "final_paid", label: "Final 50% paid", color: "green" },
  { id: "needs_fix", label: "Needs fix", color: "rose" },
] as const;

export const TAX_STATUS_OPTIONS = [
  { id: "us_person", label: "US person (W-9)" },
  { id: "non_us_individual", label: "Non-US individual (W-8BEN)" },
  { id: "non_us_business", label: "Non-US business (W-8BEN-E)" },
] as const;

export const ACCOUNT_TYPE_OPTIONS = [
  { id: "checking", label: "Checking" },
  { id: "savings", label: "Savings" },
  { id: "business", label: "Business" },
] as const;

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function localCodeRule(country: string | null | undefined): LocalCodeRule {
  return (country && LOCAL_CODE_RULES[country]) || DEFAULT_LOCAL_CODE_RULE;
}

export function normalizeHandle(raw: string): string {
  let value = raw.trim();
  const urlMatch = value.match(/(?:x\.com|twitter\.com)\/(@?[A-Za-z0-9_]{1,15})/i);
  if (urlMatch) value = urlMatch[1];
  value = value.replace(/^@+/, "");
  return value;
}

export function handleKey(raw: string): string {
  return normalizeHandle(raw).toLowerCase();
}
