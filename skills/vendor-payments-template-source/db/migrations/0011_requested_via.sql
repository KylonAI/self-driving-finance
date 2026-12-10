-- A request relayed by an Agent keeps the human requester and the relaying Agent separately.
ALTER TABLE payment_requests ADD COLUMN requested_via TEXT CHECK (requested_via IS NULL OR requested_via ~ '^([0-9a-f]{12}|user_[A-Za-z0-9]+)$');
