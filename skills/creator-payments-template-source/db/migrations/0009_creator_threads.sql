-- Links from each creator to their chat threads: one or more conversation threads and the payment thread.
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
