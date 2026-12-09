-- designated approvers approve payments in Vendor Payments as well as on AP Agent's card (template policy):
-- one place to see what waits for them. The App records who approved exactly which details, then
-- posts the approval in the payment's thread as the approver's own message. That message wakes
-- AP Agent the same way a card tap does, so AP Agent can hand the payment to Finance Agent in that turn.

-- "Approved": every required approval is in, waiting for Finance Agent to send it.
ALTER TABLE payment_requests DROP CONSTRAINT payment_requests_status_check;
ALTER TABLE payment_requests ADD CONSTRAINT payment_requests_status_check CHECK (status IN ('requested','needs_info','awaiting_approval','approved','in_transit','paid','failed','closed'));

CREATE TABLE payment_approvals (
 id TEXT PRIMARY KEY CHECK (id ~ '^apr_[0-9a-f]{16}$'),
 payment_id TEXT NOT NULL REFERENCES payment_requests(id) ON DELETE CASCADE,
 approver_id TEXT NOT NULL CHECK (approver_id ~ '^user_[A-Za-z0-9]+$'),
 decision TEXT NOT NULL CHECK (decision IN ('approve','reject')),
 reason TEXT CHECK (reason IS NULL OR length(reason) <= 1000),
 -- Exactly what was approved. Changing any of these later needs a new approval.
 payee TEXT NOT NULL,
 amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
 currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 paying_entity TEXT,
 rail TEXT,
 snapshot_sha TEXT NOT NULL CHECK (snapshot_sha ~ '^[0-9a-f]{64}$'),
 -- The approval that completes a request, and every rejection, is posted to AP Agent in the thread.
 handoff_state TEXT CHECK (handoff_state IS NULL OR handoff_state IN ('pending','sending','sent','failed','suppressed')),
 handoff_text TEXT,
 handoff_message_id TEXT,
 handoff_thread_root_id TEXT,
 handoff_http_status INTEGER,
 handoff_attempts INTEGER NOT NULL DEFAULT 0,
 handoff_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (decision = 'approve' OR reason IS NOT NULL)
);
CREATE INDEX payment_approvals_payment ON payment_approvals (payment_id, created_at);
-- One approval per person for the same details.
CREATE UNIQUE INDEX payment_approvals_once ON payment_approvals (payment_id, approver_id, snapshot_sha) WHERE decision = 'approve';

ALTER TABLE payment_request_events DROP CONSTRAINT payment_request_events_kind_check;
ALTER TABLE payment_request_events ADD CONSTRAINT payment_request_events_kind_check CHECK (kind IN ('created','imported','status','updated','provider','handoff','approval'));
