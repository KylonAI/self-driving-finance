export const paymentFields = {
 ach: [["account_holder", "Account holder name"], ["bank_name", "Bank name"], ["bank_country", "Bank country"], ["account_number", "Account number"], ["routing_number", "ACH routing number"], ["account_type", "Account type (checking or savings)"]],
 wire: [["account_holder", "Account holder name"], ["bank_name", "Bank name"], ["bank_country", "Bank country"], ["bank_address", "Bank address"], ["account_number", "Account number"], ["swift", "SWIFT / BIC"], ["wire_routing", "Wire routing number (US banks, if applicable)"], ["intermediary", "Intermediary bank instructions (if required)"]],
 iban: [["account_holder", "Account holder name"], ["bank_name", "Bank name"], ["bank_country", "Bank country"], ["iban", "IBAN"], ["swift", "SWIFT / BIC"]],
 paypal: [["paypal_email", "PayPal email"]],
} as const;
export type Method = keyof typeof paymentFields;
export const statusLabels: Record<string,string> = {pending_verification:"Pending verification", verified:"Details verified", needs_information:"Needs information"};
export const methodLabels: Record<Method,string> = {ach:"US bank transfer (ACH)",wire:"International / domestic wire",iban:"Bank transfer (IBAN)",paypal:"PayPal"};
// Exhaustive exceptions; every other field remains required for its selected method.
export function optionalBankField(key:string, method:Method){
 return key === "bank_name" || key === "bank_address" || key === "wire_routing" || key === "intermediary" || (key === "bank_country" && method !== "wire") || (key === "swift" && method === "iban");
}
export interface Submission {id:string;legal_name:string;vendor_type:string;contact_name:string|null;contact_email:string;payee_address:string|null;country:string;currency:string;payment_method:Method;payment_details:Record<string,string>;service_description:string|null;amount:string|null;invoice_number:string|null;invoice_name:string|null;status:string;created_at:string;updated_at:string;}
