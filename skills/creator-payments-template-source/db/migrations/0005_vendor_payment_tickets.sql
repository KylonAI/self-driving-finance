-- Creator payout tickets mirrored from the Vendor Payments App by the 10-minute Automation,
-- so the live payment board can show each creator's payment request status. Vendor Payments stays the owner;
-- this is a read-only copy keyed by its payment id and fully replaced on every complete sync.
CREATE TABLE IF NOT EXISTS vp_tickets (
  id text PRIMARY KEY,
  ref_no integer,
  payee text,
  handle_key text,
  category text,
  status text NOT NULL,
  amount numeric(12,2),
  currency text,
  next_step text,
  requested_on date,
  paid_on date,
  source_updated_at timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vp_tickets_handle_key_idx ON vp_tickets (handle_key);

CREATE TABLE IF NOT EXISTS vp_sync_runs (
  id bigserial PRIMARY KEY,
  synced_at timestamptz NOT NULL DEFAULT now(),
  ticket_count integer NOT NULL
);
