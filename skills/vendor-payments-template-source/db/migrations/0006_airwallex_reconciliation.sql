-- Airwallex reconciliation fields filled by the webhook and daily check.
-- Provider amounts sit beside the original request amount and currency so mismatches are visible.
ALTER TABLE payment_requests ADD COLUMN airwallex_transfer_id TEXT CHECK (airwallex_transfer_id IS NULL OR airwallex_transfer_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
ALTER TABLE payment_requests ADD COLUMN amount_sent NUMERIC(18,2) CHECK (amount_sent IS NULL OR amount_sent > 0);
ALTER TABLE payment_requests ADD COLUMN amount_sent_currency TEXT CHECK (amount_sent_currency IS NULL OR amount_sent_currency ~ '^[A-Z]{3}$');
ALTER TABLE payment_requests ADD COLUMN fee NUMERIC(18,2) CHECK (fee IS NULL OR fee >= 0);
ALTER TABLE payment_requests ADD COLUMN fee_currency TEXT CHECK (fee_currency IS NULL OR fee_currency ~ '^[A-Z]{3}$');
ALTER TABLE payment_requests ADD COLUMN settled_at TIMESTAMPTZ;
ALTER TABLE payment_requests ADD COLUMN discrepancy TEXT;
ALTER TABLE payment_requests ADD COLUMN reconciled_at TIMESTAMPTZ;
ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_amount_sent_pair CHECK ((amount_sent IS NULL) = (amount_sent_currency IS NULL));
ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_fee_pair CHECK ((fee IS NULL) = (fee_currency IS NULL));
CREATE UNIQUE INDEX payment_requests_airwallex_transfer_idx ON payment_requests(airwallex_transfer_id) WHERE airwallex_transfer_id IS NOT NULL;
