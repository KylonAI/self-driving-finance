-- Who approves payments and from what amount a second approval is needed, stored with the App so
-- one prebuilt version serves every team. No row: the deployment's environment settings apply.
CREATE TABLE approval_settings (
 id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
 version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
 two_approvals_from_usd NUMERIC(12,2) NOT NULL CHECK (two_approvals_from_usd >= 0 AND two_approvals_from_usd <= 1000000),
 -- {"user_...": "Display name"}
 approvers JSONB NOT NULL CHECK (jsonb_typeof(approvers) = 'object' AND approvers <> '{}'::jsonb),
 ap_agent_id TEXT CHECK (ap_agent_id IS NULL OR ap_agent_id ~ '^[0-9a-f]{12}$'),
 updated_by TEXT NOT NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Every version that ever applied, so an approval can be checked against the rules of its time.
CREATE TABLE approval_settings_history (
 version INTEGER PRIMARY KEY,
 two_approvals_from_usd NUMERIC(12,2) NOT NULL,
 approvers JSONB NOT NULL,
 ap_agent_id TEXT,
 updated_by TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
