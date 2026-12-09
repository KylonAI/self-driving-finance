-- Confirmed launch roster and the X quote posts synced by an Automation from the configured launch post.
CREATE TABLE IF NOT EXISTS launch_roster (
  handle_key text PRIMARY KEY,
  handle text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('core', 'partner')),
  source text,
  fee_usd numeric(10,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS x_quote_posts (
  tweet_id text PRIMARY KEY,
  handle text NOT NULL,
  handle_key text NOT NULL,
  quoted_post_id text NOT NULL,
  posted_at timestamptz,
  views integer,
  likes integer,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS x_quote_posts_handle_key_idx ON x_quote_posts (handle_key);

CREATE TABLE IF NOT EXISTS x_sync_runs (
  id bigserial PRIMARY KEY,
  synced_at timestamptz NOT NULL DEFAULT now(),
  quote_count integer NOT NULL,
  complete boolean NOT NULL DEFAULT true
);
