# Sandbox acceptance checks

- A supplier invoice produces a single payment item and one approval request in its thread. Repeated intake and repeated receipts do not create a second payment.
- A large invoice needs two different authorized reviewers. A review agent cannot execute a transfer. The production provider's own approval flow remains separate from the thread decision.
- A missing creator post blocks the item. Any exception for an agreed, verified creator bill needs a written policy and explicit opt-in; the provider still enforces its own rules.
- A company card item goes to a named cardholder, not to the transfer executor.
- A receipt closes the item only if amount and currency match. Differences and missing receipts appear in the next digest.
- A payroll handoff is not a payment or filing receipt. Require confirmation from the payroll provider before recording completion.
