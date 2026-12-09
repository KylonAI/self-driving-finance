ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS paypal_invoice_url TEXT NULL;
ALTER TABLE payment_details DROP CONSTRAINT IF EXISTS payment_details_payment_method_check;
ALTER TABLE payment_details ADD CONSTRAINT payment_details_payment_method_check CHECK (payment_method IN ('bank_transfer', 'stripe', 'paypal'));
