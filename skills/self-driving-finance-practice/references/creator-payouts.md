# Creator Payout Workflow

This workflow pairs the public Creator Payments App (`skills/creator-payments-template-source/`) with the internal Vendor Payments ledger and a dedicated creator payment room (for example `#launch-x-payment`).

## 1. Post-first payout gate

- Creator sponsorships are paid **after the deliverable is verified live**, unless a campaign lead explicitly approves a split in the creator's negotiation thread.
- Quotes, invoices, Stripe links, and scheduling confirmations are not authorization to prepay.
- Before requesting payment, verify the live post URL matches the approved draft and check prior payout records (including multi-post bundle balances) so a prepaid bundle post is never billed twice.

## 2. Corridor routing built into the Creator Payments form

- **Creators based in India (or using an Indian bank account)**: the form routes them to **PayPal invoice** (`paypal.com/invoice/...`, billed to your configured company entity in the agreed USD amount) rather than Indian bank transfer, avoiding IFSC/address/RBI purpose-code holds. `paypal.me` links are rejected by form validation.
- **Creators outside India**: the form accepts **international bank transfer** (collecting corridor-appropriate local routing codes such as ABA, Sort code, BSB, IBAN, or Transit + Institution) or **Stripe invoice/link**.
- **UGC tax and sanctions checks**: private invite links (`/ugc/[token]`) collect W-9 / W-8BEN details and run OFAC sanctions screening against the configured list before payout approval.

## 3. One thread per creator

`code/automations/creator-payments-sync.ts` polls the Creator Payments App on a schedule and maintains one thread per creator handle:

- **Thread title**: `@handle (https://x.com/handle) | $amount method, status | post status` (automatically renamed whenever payment or post status changes).
- **Thread root**: creator profile link, current payout summary, link to the Creator Payments record, and post verification status.
- **Replies**: full creator submission snapshot (excluding internal-only fields) and structured payout coordinates, followed by live post link notifications when submitted.
- **Re-submissions**: newer submissions from the same handle post into the existing thread and mark older unpaid records `superseded`.
