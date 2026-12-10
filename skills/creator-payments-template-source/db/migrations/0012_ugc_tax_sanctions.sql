-- UGC tax form details and OFAC sanctions screening.
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS us_tin_type TEXT NULL;          -- ssn | ein (W-9)
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS us_tin TEXT NULL;               -- full TIN, team only
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS foreign_tin TEXT NULL;          -- W-8 foreign tax ID, team only
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS residence_country TEXT NULL;    -- W-8 Part II treaty country
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS treaty_claim BOOLEAN NULL;
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS treaty_article TEXT NULL;
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS treaty_rate NUMERIC NULL;       -- percent, royalties
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS tax_signed_on DATE NULL;
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS tax_expires_on DATE NULL;       -- W-8: 31 Dec of the third year after signing
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS sanctions_status TEXT NOT NULL DEFAULT 'unchecked'; -- unchecked | clear | possible_match | blocked
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS sanctions_checked_at TIMESTAMPTZ NULL;
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS sanctions_list_date TIMESTAMPTZ NULL;
ALTER TABLE ugc_payment_profiles ADD COLUMN IF NOT EXISTS sanctions_matches JSONB NULL;

-- Local copy of OFAC's downloadable SDN and Consolidated (non-SDN) lists, names and aliases.
CREATE TABLE IF NOT EXISTS ofac_names (
  list TEXT NOT NULL,          -- sdn | cons
  ent_num INTEGER NOT NULL,
  name TEXT NOT NULL,
  norm TEXT NOT NULL,
  kind TEXT NULL               -- individual | entity | aka ...
);
CREATE INDEX IF NOT EXISTS ofac_names_norm ON ofac_names (norm);
CREATE TABLE IF NOT EXISTS ofac_meta (
  id INTEGER PRIMARY KEY DEFAULT 1,
  list_date TIMESTAMPTZ NULL,  -- OFAC's Last-Modified for SDN.CSV
  fetched_at TIMESTAMPTZ NOT NULL,
  name_count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ofac_names_staging (LIKE ofac_names);
