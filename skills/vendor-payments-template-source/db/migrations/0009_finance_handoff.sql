-- New payment requests go straight to Finance Agent, the finance Agent, through the Finance Agent's own intake
-- Automation (template policy): nobody has to wake Finance Agent by hand and no other Agent gets
-- access to Finance Agent. Only ids travel; Finance Agent reads the request itself from this App.
CREATE TABLE payment_request_handoffs (
 id TEXT PRIMARY KEY CHECK (id ~ '^dsp_[0-9a-f]{16}$'),
 payment_id TEXT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK (kind IN ('created','resent')),
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','uncertain','suppressed')),
 requested_by TEXT NOT NULL,
 error TEXT CHECK (error IS NULL OR error IN ('not_configured','rejected','server_error','no_response')),
 last_http_status INTEGER,
 attempts INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 attempted_at TIMESTAMPTZ,
 delivered_at TIMESTAMPTZ
);
CREATE INDEX payment_request_handoffs_payment ON payment_request_handoffs (payment_id, created_at DESC);
-- A request is handed over automatically at most once; later sends are explicit resends.
CREATE UNIQUE INDEX payment_request_handoffs_created_once ON payment_request_handoffs (payment_id) WHERE kind = 'created';
-- At most one send in flight per request, even when two people click at once.
CREATE UNIQUE INDEX payment_request_handoffs_one_in_flight ON payment_request_handoffs (payment_id) WHERE state IN ('pending','sending');

-- Each handoff the Finance Agent's intake accepted is part of the request's history.
ALTER TABLE payment_request_events DROP CONSTRAINT payment_request_events_kind_check;
ALTER TABLE payment_request_events ADD CONSTRAINT payment_request_events_kind_check CHECK (kind IN ('created','imported','status','updated','provider','handoff'));
