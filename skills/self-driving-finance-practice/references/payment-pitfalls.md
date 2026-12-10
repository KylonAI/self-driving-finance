# Production Payment Pitfalls (Living Checklist)

Every item below came from a real AP incident. Keep one living checklist per workspace and update the existing entry whenever a provider changes behavior instead of creating duplicate copies.

## 0. Decide who executes before posting the approval card

- A bank transfer Agent executes only supported bank API transfers after approval. **Company-card checkouts (Stripe payment links, Stripe invoices, PayPal guest invoices) require an authorized human cardholder.**
- Identify the execution path at intake. For card payments, label the approval card clearly ("Company card checkout, human execution required") and name the assigned cardholder up front so the team does not wait hours after approval.
- Card authorization never carries over automatically from a prior payment. Always confirm cardholder and last four digits after checkout, attach the receipt screenshot, and never share full card numbers or OTP codes in chat.

## 1. Duplicate payment prevention

- **Never allow two execution paths for one deliverable**: posting a second approval or send card in a separate thread can result in two signed transfers. Always keep one thread and one active card per payment; if a replacement card is needed, withdraw the old card first.
- **Check in-flight states during duplicate screening**: a duplicate check must include transfers currently in `IN_APPROVAL`, `SCHEDULED`, and `PROCESSING`, plus any linked `transfer_id` already recorded on the ledger, not only `PAID` records.
- **Cardholder clicked Pay early**: if a cardholder pays an invoice before the approval card is tapped, immediately mark the ledger `paid` to block a duplicate bank transfer, then post a retroactive approval record in the thread. Never refund and repay just to fix order.

## 2. Channel-specific pitfalls

### Airwallex LOCAL / ACH
- Confirm `Checking` vs `Savings` from source evidence before approval.
- Do not swap ACH routing numbers with Fedwire routing numbers; `LOCAL` requires the ACH routing number.
- Copy `account_name` verbatim from the payee's bank profile; typos cause silent returns.

### Airwallex SWIFT
- Small SWIFT payouts frequently lose USD 15 to 27 to wire and intermediary fees. Quote live fees before approval, compare against `LOCAL`, and state `OUR` / `SHA` / `BEN` terms clearly on the card.
- Note daily cut-off windows; neither `SWIFT` nor `LOCAL` guarantees zero fees or same-day settlement.

### Stripe payment links and invoices (company card)
- Check the checkout currency toggle: Stripe links sometimes default to USD conversion on EUR/GBP invoices.
- Paying a EUR invoice with a USD company card can still incur ~4% FX conversion at Stripe even when EUR is selected. Book accounting from the actual settled USD charge on the receipt rather than promising zero FX.
- Verify the invoice number is active (not voided or superseded).
- An active card can still decline if a shared budget limit is exhausted. Always confirm no charge cleared before retrying; never click Pay repeatedly.

### PayPal invoices
- Pay invoices (`paypal.com/invoice/...`) by company card as a guest; reject `paypal.me` links because they cannot be paid via standard corporate invoice checkout.
- Verify the bill-to entity name matches your company (not an individual employee's name) and the currency matches the agreed contract before paying.
- Marking an old PayPal invoice void internally does not cancel it externally; ask the vendor to cancel it and keep proof before switching to bank transfer.
- Generic merchant names and matching amounts are not enough for reconciliation; match timestamp, transaction ID, and card last four digits.

### Wise / Payoneer
- Never accept a `wise.com/pay` link as bank coordinates; request the full receiving account details page.
- Verify account holder entity alignment: if the contract is with an LLC, do not reuse an individual personal Wise account without resolving entity mismatch.

### Multi-invoice payroll / contractor platforms (for example Deel)
- Sum all sub-invoices plus processing fees in the current cycle so a small USD 5 fee balance does not stall clearance. Always pull the latest payment reference instead of reusing a failed batch reference.

## 3. Compliance holds (RFI) and tracing

- **Request for Information (RFI) holds**: bank providers occasionally pause a released transfer asking for an invoice, website URL, and legal explanation of a sole proprietor's trading name. When a hold appears, prepare the exact written response and attachments in the thread immediately for the account admin to paste into the bank portal, mark the ledger `needs_info`, and **never** create a replacement transfer.
- **Status words are not settlement**: `IN_APPROVAL`, `SCHEDULED`, and `PROCESSING` are not sent; `SENT` is not paid; `PAID` does not guarantee funds have posted to the recipient's bank account.
- **When a payee says funds have not arrived after `PAID`**: share the transfer receipt, exact local-currency amount, and reference so their bank can trace it (request UTR/local clearing trace from the provider if needed). Never issue a second payment while a transfer is `PAID` or unconfirmed.
- **Refunds**: a provider refund ID is not proof of funds returned. Track provider refund status separately from your actual bank deposit credit.
