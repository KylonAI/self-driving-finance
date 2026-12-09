-- Supplemental contact name and payee address may be omitted. Existing data is untouched.
ALTER TABLE vendor_submissions ALTER COLUMN contact_name DROP NOT NULL;
ALTER TABLE vendor_submissions ALTER COLUMN payee_address DROP NOT NULL;
