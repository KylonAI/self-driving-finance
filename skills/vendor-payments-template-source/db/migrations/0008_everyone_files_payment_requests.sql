-- Everyone in the workspace files payment requests here (Approver 1, 2026-10-10: all payment
-- requests go through this App, so colleagues without access to Finance Agent can still ask).

-- Invoice date, printed on the invoice.
ALTER TABLE payment_requests ADD COLUMN issued_on DATE;

-- Invoices attached in the App itself (same limits as vendor submissions), so anyone filing a
-- request can attach the invoice without access to the vendor-payment Room's files.
ALTER TABLE payment_requests ADD COLUMN invoice_name TEXT;
ALTER TABLE payment_requests ADD COLUMN invoice_type TEXT CHECK (invoice_type IS NULL OR invoice_type IN ('application/pdf','image/png','image/jpeg'));
ALTER TABLE payment_requests ADD COLUMN invoice_data BYTEA CHECK (invoice_data IS NULL OR octet_length(invoice_data) <= 3145728);
ALTER TABLE payment_requests ADD COLUMN invoice_sha256 TEXT CHECK (invoice_sha256 IS NULL OR invoice_sha256 ~ '^[0-9a-f]{64}$');
ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_invoice_upload CHECK (
 (invoice_data IS NULL AND invoice_name IS NULL AND invoice_type IS NULL AND invoice_sha256 IS NULL) OR
 (invoice_data IS NOT NULL AND invoice_name IS NOT NULL AND invoice_type IS NOT NULL AND invoice_sha256 IS NOT NULL));

-- A note in the vendor-payment Room when someone outside it files a request, so it is not
-- missed. Same delivery rules as vendor submission reminders: production only, one claim,
-- an uncertain send is never repeated.
CREATE TABLE payment_request_notices (
 payment_id TEXT PRIMARY KEY REFERENCES payment_requests(id) ON DELETE CASCADE,
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','uncertain','suppressed')),
 message_id TEXT, last_http_status INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), attempted_at TIMESTAMPTZ, delivered_at TIMESTAMPTZ
);
