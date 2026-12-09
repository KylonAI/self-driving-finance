ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS fx_consent BOOLEAN NULL;
ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS holder_relation TEXT NULL;
ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS holder_country TEXT NULL;
ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS holder_authorized BOOLEAN NULL;
