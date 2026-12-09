-- Links from each creator to their Kylon threads: conversation threads in #creator-communications and the payment thread in #launch-x-payment.
CREATE TABLE IF NOT EXISTS creator_threads (
  id TEXT PRIMARY KEY,
  handle_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS creator_threads_handle_idx ON creator_threads (handle_key, sort);
