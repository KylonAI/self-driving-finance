# Self-Driving Finance without Kylon

Everything you need to rebuild Self-Driving Finance on your own stack: your own database, web framework, chat tool, agent runtime and bank. Nothing in this folder needs a Kylon account.

If you would rather not build it yourself, [sign up with the Finance template](https://app.kylon.io/sign-up?redirect=/launch/lp:agent-finance) and it is set up for you.

## What is in this folder

| File | What it gives you |
|---|---|
| [apps.md](apps.md) | App logic: the two Apps, every page and who can open it, every table with its key fields, the record status machines, the approval rule and the keys that stop duplicates. |
| [workflows.md](workflows.md) | Workflow design: each workflow's trigger, inputs, steps, outputs and idempotency, from invoice to paid. |
| [connections.md](connections.md) | Connection list: every outside service the system talks to, who holds the credential, the narrowest scope it needs, and what you can swap it for. |

Reusable pieces elsewhere in the repo:

- `skills/vendor-payments-template-source/db/migrations/` and `skills/creator-payments-template-source/db/migrations/`: plain Postgres SQL for every table. Run them in filename order on Postgres 14+.
- `skills/self-driving-finance-practice/`: the AP playbook (approval and routing rules, 14 bank corridors, payment pitfalls, creator payouts). Give it to any agent as instructions.
- `skills/self-driving-finance-practice/code/automations/`: the three workflow sources in TypeScript, as a reference implementation.

## The system at a glance

```mermaid
flowchart LR
  V[Vendor or requester] -->|invoice, bank details| I[Vendor intake form /vendor]
  R[Teammate in chat] -->|invoice, link, screenshot| AP[AP Agent<br/>no bank access]
  I --> SUB[(vendor_submissions)]
  AP -->|create / update| PR[(payment_requests)]
  SUB -->|verified details| PR
  PR -->|approval card| H[Designated approvers]
  H -->|approve in person| APR[(payment_approvals)]
  APR -->|approval posted in thread| AP
  AP -->|hands over approved request| FA[Finance Agent<br/>bank API, scoped key]
  FA -->|create transfer| BANK[Bank API<br/>bank-side approval workflow]
  BANK -->|signed webhook| WH[Webhook sync]
  WH -->|status, amounts, fees| PR
  WH -->|receipt| T[Payment thread]
  C[Creator] -->|payout details| CP[(payment_details)]
  C -->|live post link| PS[(post_submissions)]
  CP --> SYNC[Creator thread sync]
  PS --> SYNC
  SYNC --> CT[One thread per creator]
```

Two hard rules hold everywhere:

1. **Separation of duties.** The AP Agent prepares and tracks payments but holds no bank or card credentials. Only the Finance Agent can call the bank, and only for a request whose approvals are complete for the exact payee, amount, currency, paying entity and rail.
2. **The bank enforces the limit.** Give the Finance Agent an API key scoped to payees and transfers, and turn on the bank's own transfer approval workflow for API-initiated transfers above an amount you set. Prompts and chat buttons are workflow guardrails, not the money limit.


## Table design

Key fields only. Full columns, checks and indexes are in [apps.md](apps.md) and each App's `db/migrations/`.

### Vendor Payments

One payment request is the main record. Everything else hangs off it: who approved it, what happened to it, and the messages sent about it.

```mermaid
erDiagram
  vendor_submissions ||--o{ payment_requests : "becomes"
  payment_requests ||--o{ payment_approvals : "approved by"
  payment_requests ||--o{ payment_request_events : "history"
  payment_requests ||--o{ payment_request_handoffs : "manual resend"
  payment_requests ||--o| payment_request_notices : "chat notice"
  vendor_submissions ||--o| vendor_submission_reminders : "reminder"

  vendor_submissions {
    text id PK
    text request_hash "de-duplicates double submits"
    text legal_name
    text payment_method "ach | wire | iban | paypal"
    jsonb payment_details "corridor bank fields"
    text status "pending_verification | verified | needs_information"
  }
  payment_requests {
    text id PK "pay_..."
    int ref_no UK "VP-001"
    text payee
    numeric amount
    text currency
    text paying_entity
    text rail
    text status "requested ... paid | failed | closed"
    text source_key UK "idempotency key"
    text airwallex_transfer_id UK "one transfer per request"
    timestamptz provider_event_at "ignore older bank events"
    text thread_root_id "its chat thread"
    text submission_id FK
  }
  payment_approvals {
    text id PK "apr_..."
    text payment_id FK
    text approver_id "human user only"
    text decision "approve | reject"
    text snapshot_sha "payee, amount, currency, entity, rail"
  }
  payment_request_events {
    text payment_id FK
    text kind "created | status | provider | approval ..."
    text from_status
    text to_status
  }
  payment_request_handoffs {
    text id PK "dsp_..."
    text payment_id FK
    text state "pending | sending | sent | failed; one in flight"
  }
```

### Creator Payments

One creator (`handle_key`) can send payout details more than once; the newest replaces the older unpaid ones. Posts link to the payout they unlock, and each creator's chat threads are linked by the same handle.

```mermaid
erDiagram
  payment_details ||--o{ post_submissions : "unlocked by"
  payment_details }o--o{ creator_threads : "same handle_key"
  payment_details }o--o{ payment_log : "timeline"
  ugc_payment_invites ||--o{ ugc_payment_profiles : "filled in"

  payment_details {
    text id PK
    text handle_key "lowercased X handle"
    numeric agreed_fee_usd
    text payment_method "bank_transfer | stripe | paypal"
    text account_number "plus holder, bank, swift, local code"
    text paypal_invoice_url "or stripe_link_deposit"
    text status "new ... paid_in_full | superseded"
  }
  post_submissions {
    text id PK
    text handle_key
    text post_url
    text payment_detail_id "latest payout, no FK"
    text status "new | verified | final_paid | needs_fix"
  }
  creator_threads {
    text id PK
    text handle_key
    text kind "conversation or payment thread"
    text url
  }
  payment_log {
    text handle_key
    text source_key UK "no duplicate entries"
  }
  ugc_payment_invites {
    text token PK
    text application_id UK
  }
  ugc_payment_profiles {
    text token FK
    text payment_review "submitted | verified"
    text tax_review
    text sanctions_status
  }
```

## Roles

| Role | Who | Can do | Cannot do |
|---|---|---|---|
| Requester | Any teammate, or a vendor through the public form | Raise a payment, attach an invoice, edit their own request while it is `requested` or `needs_info` | Approve, see other people's requests |
| Finance team | Members of the finance channel | See and work on every request, review vendor submissions, resend to the Finance Agent | Approve unless also a designated approver |
| AP Agent | An agent with zero bank or card credentials | Create and update payment requests, verify details, post one approval card, mark card fast-track creator payouts ready ([workflow 5](workflows.md#5-creator-payout-fast-track)) | Approve a request, call the bank |
| Approver | Named humans (`PAYMENT_APPROVERS_JSON`) | Approve or reject in person in the App | Approve through a relayed message or as an agent |
| Finance Agent | An agent holding the scoped bank key | Execute a transfer whose approvals are complete | Approve. By policy it never edits payment details; the template does not block this, so enforce it in your own permissions. |
| Cardholder | A human with the capped company card | Pay Stripe and PayPal invoices by hand, post the receipt | |
| Payment admin | Finance people, plus the identity that runs the creator thread sync (`PAYMENT_ADMIN_IDS`) | Read full creator payout details, board and match views | |


## Build order

1. **Database.** Create two Postgres databases (or two schemas) and run each App's migrations in order.
2. **Sign-in.** Put both Apps behind your SSO and answer four questions on every request: is this a team member, is this on the finance team, is this a designated human approver acting in person (not an agent or delegated session), is this a payment admin. Keep `/vendor`, `/received`, `/payment`, `/post`, `/done`, `/ugc/[token]` and the form submission endpoints public.
3. **Apps.** Build the pages and endpoints in [apps.md](apps.md), or reuse the Next.js sources in `skills/*-template-source/` and replace the files under `lib/kylon/` with your own auth and chat calls.
4. **Agents.** Create the AP agent (playbook from `skills/self-driving-finance-practice/`, no bank credentials) and the Finance agent (bank key only). See [connections.md](connections.md).
5. **Bank sandbox.** Connect the bank's sandbox, register the webhook, and run one made-up payment end to end.
6. **Workflows.** Add the workflows in [workflows.md](workflows.md) in dry-run mode first; switch them to write mode after you have read the logs.
7. **Go live.** Confirm the scoped bank key and the bank's own approval workflow, then connect the live account.

## What to replace, what to keep

- Database: run `skills/vendor-payments-template-source/db/migrations/*.sql` and `skills/creator-payments-template-source/db/migrations/*.sql` in filename order on Postgres 14+.
- Sign-in: replace the Kylon viewer check with your own SSO. Keep the four questions: team member, finance team, designated human approver acting in person, payment admin.
- Chat: replace Kylon threads and cards with Slack, Teams or email. Keep one thread per payment and one per creator, and one actionable approval message per payment.
- Agents: any agent runtime works, as long as the AP agent has no bank credentials and the finance agent's bank key is scoped and covered by the bank's approval workflow.
- Bank: start on the bank's sandbox, run the whole flow with made-up data, then confirm the scoped key and approval workflow before connecting the live account.

