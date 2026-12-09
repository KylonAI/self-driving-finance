-- No backfill: only future successfully inserted submissions receive reminders.
CREATE TABLE vendor_submission_reminders (
 submission_id TEXT PRIMARY KEY REFERENCES vendor_submissions(id) ON DELETE CASCADE,
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','uncertain','suppressed')),
 message_id TEXT, last_http_status INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), attempted_at TIMESTAMPTZ, delivered_at TIMESTAMPTZ
);
