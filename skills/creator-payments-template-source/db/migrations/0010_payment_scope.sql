-- What this payment covers: creators pick 1 post / 1 quote / 1 post + 3 quotes, or Other with a description.
ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS payment_scope TEXT NULL;
ALTER TABLE payment_details ADD COLUMN IF NOT EXISTS payment_scope_other TEXT NULL;
