# Approval Authority, Agent Separation, and Routing

## 1. Two-agent separation of duties and bank-side approval

- **AP Agent (no payment keys)**: receives requests in chat, verifies invoices and public company registries, checks for duplicates across bank and card channels, collects missing corridor fields, posts one approval card in the payment's thread, and keeps the Vendor Payments App up to date.
- **Finance Agent (restricted execution)**: holds banking transfer credentials (for example Airwallex) and is accessible only to authorized approvers. It executes only the exact transfer approved on the card or in the Vendor Payments App, after confirming payee, amount, currency, paying entity, and rail match verbatim.
- **Bank-side approval (mandatory)**: never rely solely on agent instructions or chat approvals to bound financial exposure. Give the Finance Agent a **scoped API key that can only call the APIs it needs**, and turn on the **bank's transfer approval workflow for API-initiated transfers**, so transfers at or above the amount you set must be approved in the bank's own app (for Airwallex, the Airwallex app). An API key limits which APIs can be called, not amounts; the approval workflow is the amount gate. Treat prompt rules as workflow guardrails and the bank-side approval workflow as the hard ceiling.
- Other agents in the workspace never invoke the Finance Agent directly; every request routes through the AP Agent first.

## 2. Thread-native intake

- Requesters do not have to fill out an internal form first. They drop the invoice, payment link, screenshot, or agreement directly into a thread in `#vendor-payment`.
- The AP Agent opens or updates the ledger record in the Vendor Payments App and links the record back to that thread (`thread_root_id`).
- Any missing-detail follow-up, approval decision, Finance handoff, execution receipt, and reconciliation update stays in that same thread.

## 3. Approval thresholds

- **Ordinary vendor payments below USD 1,000** (or conservative USD ceiling equivalent): one personal approval by any designated approver (for example any of 4 executives). Relayed approvals ("someone said OK") and DM replies do not count.
- **USD 1,000 and above**: dual in-person approval by two designated founders/executives. Unknown currencies always default to dual approval.
- **Always dual-approved regardless of amount**: founder loan repayments, intercompany transfers, and historical settlements.
- **Batch evaluation**: evaluate every line item individually, never by splitting an invoice to stay under the threshold.
- **Material change invalidates prior approval**: changing payee, amount, currency, paying entity, rail, or bank account requires a fresh approval. Missing-field continuations (such as supplying an omitted ACH account type) preserve the original approval via a one-click continuation card to the authorized approver.

## 4. One active approval card per payment

- Post at most one actionable approval card per payment, strictly inside its originating thread (never duplicate in the main room or in a second thread).
- Reminders post one short sentence with a link back to the existing card.
- Replace an existing card only when a material field changed or the prior card is no longer clickable; withdraw or supersede the old card first so two paths can never both be clicked.

## 5. Under-$1,000 creator card fast-track

When all four conditions hold, the AP Agent can mark a creator payout ready for company-card checkout without posting a founder approval card:

1. Single payout is strictly below USD 1,000 (or equivalent) and paid by company card (Stripe invoice/link or PayPal invoice, never bank transfer).
2. Agreed price is documented by the campaign owner.
3. The published deliverable (post, quote, or video) is verified live and matches the approved draft.
4. Cross-channel duplicate check passes cleanly.

The AP Agent logs the record in Vendor Payments as `approved` with the next step set to the designated cardholder, attaches the price proof, live link, and duplicate check, and notifies the cardholder in-thread. Once paid, the cardholder posts the receipt screenshot and last four digits of the card so the AP Agent marks it `paid`.

## 6. Company payee verification

Before posting an approval card for a company payee:
- Check the legal entity in its official public register (for example UK Companies House, Singapore ACRA, or US state registry).
- Confirm the company is active, matches the invoice issuer, and links to the contact you are dealing with.
- Record the register link and status on both the payment record and the approval card; flag dissolved entities, missing records, or name mismatches before approval.
