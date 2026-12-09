-- Six-step creator payment flow: Submitted -> Checking -> Verified/Approved -> Payment requested -> Paid -> Confirmed.
ALTER TABLE payment_details DROP CONSTRAINT IF EXISTS payment_details_status_check;
ALTER TABLE payment_details ADD CONSTRAINT payment_details_status_check CHECK (
  status IN ('new', 'checking', 'needs_fix', 'verified', 'approved', 'payment_requested', 'deposit_paid', 'paid_in_full', 'confirmed', 'superseded')
);
