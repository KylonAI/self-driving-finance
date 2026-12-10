-- UGC creator payment details. One invite per approved UGC applicant,
-- created by the approval email Automation; the creator opens /ugc/<token> from that email only.
CREATE TABLE IF NOT EXISTS ugc_payment_invites (
  token TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  ugc_record_id TEXT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  country TEXT NULL,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ugc_payment_invites_application ON ugc_payment_invites (application_id);

-- Every submission is kept; the newest per application is the current one (older ones superseded).
CREATE TABLE IF NOT EXISTS ugc_payment_profiles (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL REFERENCES ugc_payment_invites(token),
  application_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted',          -- submitted | superseded
  payment_review TEXT NOT NULL DEFAULT 'submitted',  -- submitted | verified
  tax_review TEXT NOT NULL DEFAULT 'missing',        -- missing | submitted | verified
  legal_name TEXT NOT NULL,
  payee_type TEXT NOT NULL,
  business_name TEXT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  country TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT NULL,
  city TEXT NOT NULL,
  region TEXT NULL,
  postal_code TEXT NULL,
  payment_method TEXT NOT NULL,                      -- bank_transfer | stripe
  stripe_email TEXT NULL,
  bank_account_holder TEXT NULL,
  bank_name TEXT NULL,
  bank_country TEXT NULL,
  account_currency TEXT NULL,
  account_number TEXT NULL,
  swift_bic TEXT NULL,
  local_code_type TEXT NULL,
  local_code TEXT NULL,
  account_type TEXT NULL,
  holder_relation TEXT NULL,                         -- self | company | other
  holder_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  fx_consent BOOLEAN NOT NULL DEFAULT FALSE,
  intl_transfer_ok BOOLEAN NOT NULL DEFAULT FALSE,
  tax_status TEXT NULL,                              -- us_person | non_us_individual | non_us_business
  tax_form_type TEXT NULL,                           -- w9 | w8ben | w8bene
  tax_file_name TEXT NULL,
  tax_file_mime TEXT NULL,
  tax_file BYTEA NULL,
  notes TEXT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ugc_payment_profiles_application ON ugc_payment_profiles (application_id, submitted_at DESC);
