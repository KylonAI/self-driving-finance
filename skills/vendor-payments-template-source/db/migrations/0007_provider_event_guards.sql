-- Safer Airwallex updates (provider event ordering guards).
-- provider_event_at: time of the last provider event applied; older or repeated events are ignored.
-- provider_status: the provider's own status word (e.g. PAID), shown as-is; it never means "arrived" by itself.
-- settled_basis: the evidence for settled_at (e.g. settlement event, payee confirmation); the two go together.
ALTER TABLE payment_requests ADD COLUMN provider_status TEXT CHECK (provider_status IS NULL OR provider_status ~ '^[A-Z_]{2,40}$');
ALTER TABLE payment_requests ADD COLUMN provider_event_at TIMESTAMPTZ;
ALTER TABLE payment_requests ADD COLUMN settled_basis TEXT;
ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_settled_pair CHECK ((settled_at IS NULL) = (settled_basis IS NULL));
ALTER TABLE payment_request_events DROP CONSTRAINT payment_request_events_kind_check;
ALTER TABLE payment_request_events ADD CONSTRAINT payment_request_events_kind_check CHECK (kind IN ('created','imported','status','updated','provider'));
