---
name: install-finance
description: Guide a team or client from a first conversation to a working, two-agent accounts payable and creator payout system in Kylon. Interviews the team on interactive cards (scope, paying entities, approvers, thresholds, payment rails, and bank-side approval), drafts a concrete setup plan for sign-off, then builds the Rooms, separated AP and Finance Agents, generic white-label Vendor Payments and Creator Payments Apps, all three Automation workflows rehearsed in DRY_RUN against a banking sandbox, and a final live-banking gate (bank-side approval verified, then a separate go-live approval). Use when someone asks to set up vendor payments, accounts payable, creator payouts, or self-driving finance in Kylon.
human_description: Guides an Agent through designing your payment approval and reconciliation setup with you, verifying bank-side payment approval, and building the Apps and Automations step by step.
---

# Install Self-Driving Finance

This skill leads a team from a first conversation to a working accounts payable (AP) and creator payout system in four phases: **Ask, Design, Build Apps and Roles, Build and Rehearse Workflows**. Nothing is created, connected, or scheduled until the team approves the plan.

## Ground rules

- **Design before build.** Phases 1 and 2 only ask questions and produce a concrete setup plan. Do not create Rooms, Apps, Automations, or Connections before the team approves the plan card in step 4.
- **Hard separation of duties.** The AP Agent handles intake, company registry checks, duplicate screening, corridor field collection, approval cards, and ledger updates, and MUST hold **zero** banking or payout credentials. Only a separate, restricted Finance Agent holds banking API access (for example Airwallex), and only authorized approvers may trigger it.
- **Sandbox first, live banking last.** Until step 12, the Finance Agent may hold only a banking **sandbox** (test-mode) connection, or none. A live banking account is connected only at step 12, in this order: (1) every Automation has passed its `DRY_RUN` rehearsal and the synthetic smoke test against the sandbox, (2) a finance owner confirms on the Bank Approval card that the Finance Agent's API key is scoped to the APIs it needs and that the bank's transfer approval workflow covers API-initiated transfers, with approval in the bank's own app at or above the set amount, (3) a finance owner approves the separate Go-Live card. Never rely on prompts, Skills, or chat approval cards as the sole monetary limit, and never treat plan approval (step 4) as approval to go live.
- **Logs carry counts, not people.** Rehearsal and live logs print counts, field names and lengths only. Never print creator or vendor names, emails, bank or tax fields, or amounts tied to a payee.
- **Rehearse every workflow in `DRY_RUN` first.** Every Automation template in `skills/self-driving-finance-practice/code/automations/` defaults to `DRY_RUN = true` (`process.env.DRY_RUN !== "0"`). Always run once with `DRY_RUN=1`, inspect the logs and zero-write counts with the team, and only switch to `DRY_RUN=0` after explicit approval. Never replay a live bank transfer to test a webhook Automation.
- **Ask with cards, never with a wall of questions in chat.** Send one Kylon card (`kylon workspace ui send`) per round using the ready-made payloads in `references/interview-cards.md`. Prefill any answers you already know from the conversation, play back what you understood in one line after each submission, then move to the next round.
- **Keep Apps generic and clean.** Both App templates start with empty schemas and zero real data. Set `NEXT_PUBLIC_BRAND_NAME` to the team's own company name during App setup.

## Quick start (single entity, vendor payments only)

Use this shortcut when a small team wants only Vendor Payments with one paying entity and one or two approvers:

1. Send **Round 1** and **Round 2** combined (or skip Creator Payments questions if already declined).
2. Post a concise one-screen **Design and Security Plan Card** naming the Room, two Agents, Vendor Payments App env vars, approvers and threshold, the planned bank-side approval amount, and the two core Automations (`airwallex-webhook-sync` and `daily-pending-digest`).
3. Wait for explicit approval on the plan card, then run Steps 5, 6, 7, 8, 9, 11 and 12 below, in that order (skipping Step 10). Step 12 is the only point where a live banking account may be connected.

## Phase 1: Ask

Collect the team's rules in three short card rounds from `references/interview-cards.md` (send one card, wait for submission, confirm in one line, send the next):

### 1. Scope, paying entities, and brand (Round 1)
- Modules to install: **Vendor Payments only** or **Vendor Payments + Creator Payments**.
- Paying entities: one legal entity or two entities (for example US entity + International entity, mapped to `entity_us` and `entity_intl` labels).
- Brand display name (`NEXT_PUBLIC_BRAND_NAME`) and invoice Bill-To company details (if Creator Payments is included).

### 2. Approvers, thresholds, and payment rails (Round 2)
- Designated human approvers (workspace user IDs matching `^user_[A-Za-z0-9]+$`) and single vs dual approval threshold (default: `< USD 1,000` single approval; `>= USD 1,000` dual approval).
- Payment rails in use: Airwallex (or other bank transfer API), manual bank wire, company card for Stripe/PayPal invoices.
- Planned bank-side approval: the amount at or above which API-initiated transfers must be approved in the bank's own app (an API key only limits which APIs can be called, not amounts).

### 3. Rooms, agents, and workflows (Round 3)
- Target Room for AP (`#vendor-payment`) and optional Room for creator payouts (`#creator-payments`).
- Which two workspace Agents take the **AP Agent** role (zero banking credentials) and the **Finance Agent** role (restricted to authorized approvers).
- Which Automations to build now:
  1. **Airwallex webhook receipt sync** (`airwallex-webhook-sync.ts`)
  2. **Daily pending payments digest** (`daily-pending-digest.ts`) plus desired morning schedule and timezone
  3. **Creator payments thread sync** (`creator-payments-sync.ts`, if Creator Payments is in scope) plus campaign owner user IDs to notify

Record the answers in a short working brief note in the thread before drafting the plan.

## Phase 2: Design and sign-off

### 4. Present the setup plan and wait for approval

Summarize the full target architecture in one clear brief:
1. **Rooms and access**: `#vendor-payment` members, optional `#creator-payments` members, and Room guideline summary from `skills/self-driving-finance-practice/references/approval-and-routing.md`.
2. **Agent separation**: AP Agent ID (no banking connections) vs Finance Agent ID (restricted visibility; sandbox banking connection only until the step 12 go-live gate).
3. **Apps and env vars**: exact App names, visibility (`private` for Vendor Payments, `public` with team-gated views for Creator Payments), and every environment variable to set.
4. **Banking connection and bank-side approval boundary**: the API key scopes, and the transfer approval workflow (covering API-initiated transfers, with the amount at or above which approval happens in the bank's app) the human owner will configure at the banking provider.
5. **Automations (workflows)**: trigger type, schedule or webhook path, `DRY_RUN=1` rehearsal plan, and delivery Room for each selected Automation.

Send the **Design and Security Approval Card** from `references/interview-cards.md`. Do not build anything until the team clicks **Approve plan and start build**.

## Phase 3: Build Rooms, Roles, Apps, and Connections

### 5. Set up Rooms, Guideline, and Agent roles

1. Create or confirm `#vendor-payment` (and `#creator-payments` if in scope).
2. Add the approval rules, two-agent separation, single-card discipline, and duplicate-check rules from `skills/self-driving-finance-practice/references/approval-and-routing.md` into the `#vendor-payment` Room guideline.
3. Install `skills/self-driving-finance-practice/` on the AP Agent. Verify via `kylon workspace connection list` that the AP Agent has **zero** banking or card payout connections.
4. Confirm the Finance Agent is restricted so only designated approvers can invoke live payouts.

### 6. Deploy the Apps from template source

1. Follow `skills/vendor-payments-template-source/SKILL.md` to create the **Vendor Payments** custom App in `#vendor-payment`, provision its empty Postgres database, configure all required env vars (including `NEXT_PUBLIC_BRAND_NAME`, and update `ONE_APPROVAL_UNDER_USD` in `lib/payments/approval-rules.ts` if the team chose a dual-approval threshold other than USD 1,000), push, and verify the preview. Share the draft link so the human owner publishes it (never auto-publish without confirmation).
2. If Creator Payments is in scope, follow `skills/creator-payments-template-source/SKILL.md` to create the **Creator Payments** custom App, provision its empty Postgres database, configure its env vars, push, and share the draft link for the owner to publish.
3. Record both final App IDs and Room IDs.

### 7. Banking sandbox connection only

1. If the team uses a banking API (for example Airwallex), connect only its **sandbox / test-mode** account to the Finance Agent now, or leave the Finance Agent unconnected. Do **not** connect a live account in this step, even if the team already has bank-side approval configured.
2. Configure the webhook signing secret for the read/reconcile webhook Automation from the sandbox account (zero transfer-creation scope).
3. Verify via `kylon workspace connection list` that the AP Agent still has zero banking connections and the Finance Agent's banking connection is labelled sandbox / test mode.

## Phase 4: Build and Rehearse Workflows (Automations)

Follow `references/workflow-setup.md` for exact placeholder replacements, trigger definitions, and `DRY_RUN` verification commands for each Automation.

### 8. Create and test Airwallex Webhook Sync (if using Airwallex)

1. Copy `skills/self-driving-finance-practice/code/automations/airwallex-webhook-sync.ts`.
2. Replace `__VENDOR_PAYMENTS_APP_ID__` and `__FINANCE_FALLBACK_ROOM_ID__`. Keep `DRY_RUN=1` (default).
3. Create the webhook-triggered Automation in `#vendor-payment` with HMAC signature verification enabled on the inbound webhook trigger.
4. Validate with one synthetic test payload (never replay a live payout) and confirm the log prints `[DRY_RUN] would POST /api/payments/airwallex-events` and `[DRY_RUN] would post receipt card` with expected fields and zero live writes.
5. After the team accepts the dry-run log, switch `DRY_RUN=0` and keep the webhook active on the **sandbox** account. It moves to the live account only in step 12.

### 9. Create and rehearse Daily Pending Digest

1. Copy `skills/self-driving-finance-practice/code/automations/daily-pending-digest.ts`.
2. Replace `__WORKSPACE_ID__`, `__VENDOR_PAYMENT_ROOM_ID__`, and `__VENDOR_PAYMENTS_APP_ID__`. Keep `DRY_RUN=1` (default).
3. Create the cron Automation in `#vendor-payment` using the approved weekday morning schedule and timezone (for example `0 9 * * 1-5` in the team's timezone).
4. Run once in `DRY_RUN=1` against the empty or synthetic-test ledger, show the team the bucket counts and preview structure, then switch to `DRY_RUN=0` after their OK.

### 10. Create and rehearse Creator Payments Thread Sync (if Creator Payments is in scope)

1. Copy `skills/self-driving-finance-practice/code/automations/creator-payments-sync.ts`.
2. Replace `__WORKSPACE_ID__`, `__CREATOR_APP_HOME_ROOM_ID__`, `__CREATOR_PAYMENT_ROOM_ID__`, `__CREATOR_PAYMENTS_APP_ID__`, `CREATOR_SYNC_CUTOFF_ISO`, and `CREATOR_NOTIFY_USER_IDS` (`__NOTIFY_USER_ID_1__,__NOTIFY_USER_ID_2__`). Keep `DRY_RUN=1` (default).
3. Create the scheduled Automation (for example every 15 minutes) in `#creator-payments`.
4. Make sure the Agent that runs this Automation is listed in the Creator Payments App's `PAYMENT_ADMIN_IDS`; payout details are readable only by payment admins.
5. Run once in `DRY_RUN=1` and verify the log shows only counts and field lengths per thread (no creator names, emails or payout fields), then switch to `DRY_RUN=0` after the team's OK. Live thread messages still mask account numbers (`ending XXXX`).

### 11. End-to-end synthetic smoke test and handoff

1. Walk the team through one synthetic end-to-end rehearsal (made-up vendor name, `example.com` email, small synthetic amount):
   - Submit details on `/vendor` (or drop a sample invoice in a `#vendor-payment` thread).
   - Confirm the AP Agent verifies fields, posts one approval card, and cannot approve its own request (403 guard).
   - Have a human approver click Approve and verify the ledger status moves to `approved`.
   - If a banking API is in scope, run the synthetic payout end to end against the **sandbox** account and confirm the receipt card and ledger update arrive.
   - Clean up or archive the synthetic test record before live payments begin.
2. Post one short handoff checklist summarizing: Rooms, both Agents and their credential boundaries, both Apps, confirmed bank-side approval setup, and every Automation with its trigger, schedule, and live status.

### 12. Go live with the bank (separate approval)

Only after step 11 passed against the sandbox:

1. **Verify bank-side approval.** Send the **Bank Approval Confirmation Card** from `references/interview-cards.md` to a finance owner. They confirm, at the bank, that the Finance Agent's API key is scoped to the APIs it needs and that the transfer approval workflow covers API-initiated transfers, with approval in the bank's own app at or above the set amount. Ask for a screenshot of the API key scopes and the approval workflow and record the amount in the handoff note. If either is missing, stop here and keep the sandbox setup.
2. **Ask for go-live separately.** Send the **Go-Live Approval Card**. Plan approval (step 4) and cap confirmation do not count as go-live approval.
3. After the finance owner approves go-live, connect the live banking account to the Finance Agent only, move the webhook Automation's signing secret to the live account, and disconnect the sandbox connection. Confirm again that the AP Agent holds zero banking connections.
4. Update the handoff checklist with the live date, the confirmed bank-side approval amount and who approved.

