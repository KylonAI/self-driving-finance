-- Per-creator activity log: one line per event, with when, which room and what happened.
CREATE TABLE IF NOT EXISTS payment_log (
  id TEXT PRIMARY KEY,
  handle_key TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  room TEXT NULL,
  actor TEXT NULL,
  body TEXT NOT NULL,
  link TEXT NULL,
  source_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_log_handle_idx ON payment_log (handle_key, occurred_at);
CREATE UNIQUE INDEX IF NOT EXISTS payment_log_source_idx ON payment_log (source_key) WHERE source_key IS NOT NULL;
