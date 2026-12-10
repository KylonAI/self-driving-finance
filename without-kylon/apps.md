# App logic

Two Apps. In Vendor Payments, anyone on the team can file a payment request and follow their own; the finance team sees and works on every request; vendors use a public form. Creator Payments has public forms for creators and team views for finance.

The column lists below are the fields that matter for the logic. The full definitions, checks and indexes are in each App's `db/migrations/` folder.

## App 1: Vendor Payments

### Pages

| Path | Who | Purpose |
|---|---|---|
| `/vendor` | Public | Vendor enters legal name, contact, country, currency, payment method (ACH, wire, IBAN, PayPal) and bank fields, optionally an invoice. |
| `/received` | Public | Confirmation after a vendor submits. |
| `/inbox`, `/inbox/[id]` | Finance team | Review vendor submissions; mark `verified` or `needs_information`. Verifying is not approval. |
| `/payments/new` | Team | Anyone on the team files a payment request. |
| `/payments`, `/payments/[id]` | Team (own requests); finance team (all) | The ledger: payment requests, status, approvals, provider receipts and history. A requester can edit their own request while it is `requested` or `needs_info`. Approvers approve or reject here. |

### Tables

**`payment_requests`**: one row per payment that someone asked for. This is the main record.

| Field | Type | Notes |
|---|---|---|
| `id` | text, primary key | `pay_` + random hex. |
| `ref_no` | integer, unique | Human reference shown as `VP-001`. |
| `payee` | text, required | Legal name of who gets paid, 1 to 300 characters. |
| `purpose`, `category` | text | Category is one of `creator`, `agency`, `event`, `software`, `professional_services`, `ads`, `other`. |
| `amount`, `currency` | numeric, text | Amount is positive or null when unknown; currency is ISO 4217 (`USD`). |
| `status` | text | See the [status machine](#payment-request-status-machine). |
| `next_step` | text | What it is waiting on. Never holds bank account numbers. |
| `requester_id`, `requester_name`, `requested_on`, `due_on` | | Who asked and when. |
| `paying_entity` | text | `entity_us` or `entity_intl` (labels are configurable). |
| `rail` | text | How it is paid, for example `Airwallex US · ACH` or `Company card · Stripe`. |
| `thread_root_id` | text | The chat thread where this payment is discussed; every update goes back there. |
| `submission_id` | text, FK to `vendor_submissions` | Set when the request came from the public form. |
| `source_key` | text, unique | Idempotency key for imports and agent-created rows, so re-running never creates a duplicate. |
| `airwallex_transfer_id` | uuid text, unique when set | The bank transfer this request is linked to. One transfer per request. |
| `provider_status`, `provider_event_at` | | Last bank status word and its event time; used to ignore older events. |
| `amount_sent` + `amount_sent_currency`, `fee` + `fee_currency` | | Set together or not at all. |
| `settled_at` + `settled_basis` | | Set together; `PAID` from the bank alone is not settlement evidence. |
| `discrepancy`, `reconciled_at` | | Reconciliation mismatch text; drives the daily digest's first bucket. |
| `invoice_name`, `invoice_type`, `invoice_data`, `invoice_sha256` | | Optional stored invoice (PDF, PNG or JPEG, 3 MB max). All four set together. |
| `sent_on`, `paid_on`, `issued_on` | date | |
| `created_by`, `updated_by`, `created_at`, `updated_at` | | Audit. |

**`payment_approvals`**: one row per approve or reject click.

| Field | Notes |
|---|---|
| `id` | `apr_` + 16 hex. |
| `payment_id` | FK to `payment_requests`. |
| `approver_id` | Must be a human user id (`user_...`). |
| `decision` | `approve` or `reject`; a reject needs a reason. |
| `payee`, `amount`, `currency`, `paying_entity`, `rail` | Copy of what was approved. |
| `snapshot_sha` | SHA-256 of payee, amount, currency, paying entity and rail at the moment of approval. Unique per (`payment_id`, `approver_id`, `snapshot_sha`) for approvals. |
| `handoff_*` | Delivery state of the approval message: once approvals are complete, it is posted in the payment thread as the approver's own message, addressed to the AP Agent. |

**`payment_request_events`**: append-only history (`created`, `imported`, `status`, `updated`, `provider`, `handoff`, `approval`) with `from_status`, `to_status`, `note`, `actor`.

**`payment_request_handoffs`**: manual resends of a request to the Finance Agent's intake, triggered by a finance-team member. Nothing is sent automatically. At most one handoff in flight (`pending` or `sending`) per payment.

**`payment_request_notices`**, **`vendor_submission_reminders`**: one delivery record per payment or submission for chat notifications, so a retry never posts twice.

**`vendor_submissions`**: what vendors sent through `/vendor`.

| Field | Notes |
|---|---|
| `id`, `request_hash` | The form sends its own submission `id`, so a double submit lands on the same row; `request_hash` rejects a different payload sent under the same `id`. |
| `legal_name`, `vendor_type` (`company` or `individual`), `contact_name`, `contact_email`, `payee_address`, `country`, `currency` | |
| `payment_method` | `ach`, `wire`, `iban` or `paypal`. |
| `payment_details` | JSON of corridor-specific bank fields (see `skills/self-driving-finance-practice/references/payee-corridors.md`). |
| `status` | `pending_verification`, `verified` or `needs_information`. |

**`vendor_submission_limits`**: rate limit buckets for the public form.

### Payment request status machine

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> needs_info: details or invoice missing
  needs_info --> requested
  requested --> awaiting_approval: AP Agent verified, one approval card posted
  awaiting_approval --> approved: required approvals complete for current snapshot
  approved --> awaiting_approval: payee, amount, currency, entity or rail changed
  approved --> in_transit: bank SCHEDULED / PROCESSING / SENT
  in_transit --> paid: bank PAID, or card receipt posted
  in_transit --> failed: FAILED / RETURNED / REVERSED / REJECTED
  paid --> failed: newer FAILED or RETURNED event
  awaiting_approval --> needs_info: rejected (reason required)
  requested --> closed
  needs_info --> closed
  failed --> closed
```

### Approval rule

- Count only `approve` rows from designated human approvers whose `snapshot_sha` matches the request as it is now.
- Under USD 1,000 (other currencies are converted with a deliberately high USD value per unit, so a foreign amount is never treated as smaller): one approval. USD 1,000 and above, or an unknown currency: two different approvers. A request with no amount cannot be approved; set the amount first. Policy also requires two for founder loan repayments, intercompany transfers and historical settlements whatever the amount; the template leaves that to the AP Agent, so add a category check if you want code to enforce it.
- Approve and reject only work while the request is `awaiting_approval` and no bank transfer is linked. A reject needs a reason, sends the request back to `needs_info`, and cancels every approval recorded before it.
- Any change to payee, amount, currency, paying entity or rail after approval sends the request back to `awaiting_approval`; old approvals stop counting because the snapshot changed.
- Only designated human approvers can record an approval; agents and delegated sessions cannot. The `status` field itself is writable by any finance-team member (this is how the creator card fast-track in [workflow 5](workflows.md#5-creator-payout-fast-track) works), so the Finance Agent must check the approval state, not just `status`, before paying.
- **One approver only?** Either add a second approver or set the dual-approval threshold to a level you accept and rely on the bank's own approval workflow as the second check. Do not leave a dual rule with one approver: those payments can never be approved.


## App 2: Creator Payments (public forms, team views)

### Pages

| Path | Who | Purpose |
|---|---|---|
| `/payment` | Public | Creator submits payout details: bank transfer, Stripe invoice, or PayPal invoice (India only). |
| `/post` | Public | Creator submits the live post link. |
| `/done` | Public | Confirmation after a creator submits. |
| `/ugc/[token]` | Invited | UGC creator payout and tax form (W-9, W-8BEN or W-8BEN-E) with sanctions screening. |
| `/team` | Workspace members | Post submissions. Full payout details only for payment admins. |
| `/team/payments/[id]`, `/team/board`, `/team/match` | Payment admins | Payout detail, live payment board, payment vs post check. |

### Tables

**`payment_details`**: one row per payout submission.

| Field | Notes |
|---|---|
| `id` | Primary key. |
| `x_handle`, `handle_key` | `handle_key` is the lowercased handle; it groups every record for one creator. |
| `full_name`, `email`, `phone`, `country`, `payee_type` (`individual` or `business`), `business_name`, address fields | |
| `agreed_fee_usd`, `payment_scope` (`1_post`, `1_quote`, `1_post_3_quotes`, `other`) | What the payout covers. |
| `payment_method` | `bank_transfer`, `stripe` or `paypal`. |
| Bank fields | `bank_account_holder`, `bank_name`, `bank_country`, `account_currency`, `account_number`, `swift_bic`, `local_code_type`, `local_code`, `account_type`. |
| `stripe_link_deposit`, `stripe_link_final`, `stripe_email`, `paypal_invoice_url` | Card-paid rails. PayPal must be a `paypal.com/invoice` link, never `paypal.me`. |
| `holder_relation`, `holder_country`, `holder_authorized`, `fx_consent`, `tax_status` | Third-party account and FX consent checks. |
| `status` | `new`, `checking`, `needs_fix`, `verified`, `approved`, `payment_requested`, `deposit_paid`, `paid_in_full`, `confirmed`, `superseded`. A newer submission from the same handle marks older ones still in `new`, `checking`, `needs_fix`, `verified` or `approved` as `superseded`; records already in payment are kept. |

**`post_submissions`**: `x_handle`, `handle_key`, `post_url`, `extra_urls`, `platform`, `posted_on`, `payment_detail_id` (set to the creator's latest payout record; no foreign key), `status` (`new`, `verified`, `final_paid`, `needs_fix`).

**`creator_threads`**: links a `handle_key` to its chat thread(s).

**`payment_log`**: timeline per creator; `source_key` is unique so imports never duplicate.

**`ugc_payment_invites`** (`token` primary key, one per `application_id`) and **`ugc_payment_profiles`**: UGC payout and tax profile with `payment_review`, `tax_review` and `sanctions_status`.

**`ofac_names`, `ofac_meta`**: local copy of the sanctions list used for screening.

**`vp_tickets`, `vp_sync_runs`, `x_quote_posts`, `x_sync_runs`, `launch_roster`**: optional mirrors used by the board (Vendor Payments creator requests, X quote posts for launch campaigns). Skip them if you do not run launches on X.

### Validation rules worth copying

- Creators in India are paid by PayPal invoice; Indian bank transfer is refused.
- PayPal is only for creators based in India; `paypal.me` links are refused.
- Address, postcode and region rules per country (US ZIP, UK postcode, India PIN and so on); IBAN checksum; SWIFT format.
- Pay after the post is verified live, unless a campaign lead approved a split.


## Keys that keep the data clean

| Key | Prevents |
|---|---|
| `payment_requests.source_key` (unique) | Duplicate requests when an agent or import runs twice. |
| `payment_requests.airwallex_transfer_id` (unique when set) | Linking one bank transfer to two requests, or a request to a second transfer. |
| `payment_requests.provider_event_at` | Replayed or out-of-order bank events: an event only applies when its time is newer than the last one recorded for that request. |
| (`payment_id`, `approver_id`, `snapshot_sha`) on approvals | Counting the same person twice for the same details. |
| One in-flight handoff per payment | Resending to the Finance Agent twice at once. |
| Client submission `id` plus `request_hash`, and rate limit buckets | Double submits and form abuse. |
| `payment_details.handle_key` | Mixing up creators; groups resubmissions. |
| `payment_log.source_key` (unique) | Duplicate timeline entries. |

