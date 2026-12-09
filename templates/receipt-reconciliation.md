# Automation template: receipt reconciliation

**Trigger:** A verified receipt from an authorized payment provider integration. The integration is not included. Keep it disabled until the finance owner approves and the provider's sandbox test passes.

**Read:** Validate sender authenticity at the receiving boundary before extracting fields. Use the provider account, event ID and transaction reference to identify the receipt and the correct board item. Reject unknown or ambiguous matches. De-duplicate stable provider event IDs, detect conflicts and make writes retry-safe.

**Write:** Compare currency and exact integer amount with the approved record. Mark a confirmed match reconciled, or flag a mismatch for human review. Do not issue, resend or retry a payment, change payee details, or treat pending and rejected statuses as settled. Store only the minimum receipt reference and audit evidence.

**Offline check:** Run the demo and compare the vendor replay and agency amount mismatch. Synthetic events are trusted fixture input only, not webhook-authentication tests.
