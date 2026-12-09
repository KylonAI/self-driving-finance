CREATE TABLE vendor_submissions (
 id TEXT PRIMARY KEY, request_hash TEXT NOT NULL, legal_name TEXT NOT NULL, vendor_type TEXT NOT NULL CHECK (vendor_type IN ('company','individual')),
 contact_name TEXT NOT NULL, contact_email TEXT NOT NULL, payee_address TEXT NOT NULL, country TEXT NOT NULL,
 currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'), payment_method TEXT NOT NULL CHECK (payment_method IN ('ach','wire','iban','paypal')),
 payment_details JSONB NOT NULL, service_description TEXT, amount NUMERIC(18,2) CHECK (amount IS NULL OR amount > 0), invoice_number TEXT,
 invoice_name TEXT, invoice_type TEXT CHECK (invoice_type IS NULL OR invoice_type IN ('application/pdf','image/png','image/jpeg')),
 invoice_data BYTEA, status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification','verified','needs_information')),
 reviewed_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (invoice_data IS NULL OR octet_length(invoice_data) <= 3145728)
);
CREATE INDEX vendor_submissions_created_idx ON vendor_submissions(created_at DESC, id);
CREATE TABLE vendor_submission_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at TIMESTAMPTZ NOT NULL);
