import "server-only";
import {queryRows} from "@/lib/db";
import {decodeDatabaseInstant} from "@/lib/time/adapters/database";
export const safeColumns="id,legal_name,vendor_type,contact_name,contact_email,payee_address,country,currency,payment_method,service_description,amount,invoice_number,invoice_name,status,created_at,updated_at";
export function normalizeRow(row:Record<string,unknown>) {const output={...row};for(const k of ['created_at','updated_at']){const decoded=decodeDatabaseInstant(output[k]);output[k]=decoded.ok?decoded.value:null;}return output;}
export async function getSubmission(id:string) {const rows=await queryRows(`SELECT ${safeColumns},payment_details FROM vendor_submissions WHERE id = ?`,[id]);return rows[0]?normalizeRow(rows[0]):null;}
