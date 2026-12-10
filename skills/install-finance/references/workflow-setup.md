# Workflow (Automation) Setup Playbook

This guide walks an Agent through creating, rehearsing, and enabling all three TypeScript Automations shipped in `skills/self-driving-finance-practice/code/automations/`.

Always follow two safety rules for every Automation:
1. Replace every `__PLACEHOLDER__` before saving.
2. Leave `DRY_RUN=1` (the default in all three files: `const DRY_RUN = process.env.DRY_RUN !== "0";`) on the first run. Inspect the logs with the team and verify zero unwanted writes before switching to `DRY_RUN=0`.

## Overview of the three workflows

| # | Workflow | Source file | Trigger | Target Room | Writes to |
|---|---|---|---|---|---|
| 1 | Airwallex Webhook Sync | `airwallex-webhook-sync.ts` | Inbound signed webhook (HMAC) | `#vendor-payment` | `POST /api/payments/airwallex-events` + thread receipt card |
| 2 | Daily Pending Payments Digest | `daily-pending-digest.ts` | Cron (for example weekday 09:00) | `#vendor-payment` | One read-only summary card in `#vendor-payment` |
| 3 | Creator Payments Thread Sync | `creator-payments-sync.ts` | Cron (for example every 15 min) | `#creator-payments` | One thread per creator handle + title updates |

## Exact placeholder inventory

Verify every placeholder below is replaced with the team's real workspace IDs (or supplied via environment variables) before saving the Automation:

### 1. `airwallex-webhook-sync.ts`

| Constant / Env var | Placeholder in template | What to put |
|---|---|---|
| `VENDOR_PAYMENTS_APP_ID` | `__VENDOR_PAYMENTS_APP_ID__` | App ID of your deployed Vendor Payments App |
| `FINANCE_FALLBACK_ROOM_ID` | `__FINANCE_FALLBACK_ROOM_ID__` | Room ID of `#vendor-payment` (used only if an Airwallex transfer has no matched thread) |
| `DRY_RUN` | defaults to `true` unless `"0"` | Keep unset or `"1"` for rehearsal; set `"0"` only after dry-run review |

**Security scope check**:
- Configure Kylon's inbound webhook trigger with Airwallex's webhook signing secret so unsigned payloads are rejected before your code runs.
- This Automation needs ONLY webhook ingestion + Vendor Payments App API access. Never attach a bank transfer creation API key to this Automation.
- Always invoke `await runAirwallexWebhook();` at the bottom of the saved Automation script.

**Rehearsal (`DRY_RUN=1`)**:
- Test with one synthetic Airwallex webhook envelope (`id`, `name: "payout.transfer.paid"`, `account_id`, `created_at`, `data` with made-up `reference: "VP-001"` and synthetic beneficiary). Never replay a live payout or trigger a real transfer.
- Confirm the run log prints `[DRY_RUN] would POST /api/payments/airwallex-events` (field count and event name only) and `[DRY_RUN] would post receipt card` targeting the expected thread or fallback Room (block count and text length only, no payee, amount or reference).
- Confirm non-actionable `funding.scheduled` events log `[DRY_RUN] silent event skipped`.
- Show the log to the team; after approval, switch `DRY_RUN=0`.

### 2. `daily-pending-digest.ts`

| Constant / Env var | Placeholder in template | What to put |
|---|---|---|
| `KYLON_WORKSPACE_ID` | `__WORKSPACE_ID__` | Current Kylon workspace ID |
| `VENDOR_PAYMENT_ROOM_ID` | `__VENDOR_PAYMENT_ROOM_ID__` | Room ID of `#vendor-payment` |
| `VENDOR_PAYMENTS_APP_ID` | `__VENDOR_PAYMENTS_APP_ID__` | App ID of your deployed Vendor Payments App |
| `DRY_RUN` | defaults to `true` unless `"0"` | Keep `"1"` for rehearsal; set `"0"` after reviewing the sample output |

**Trigger setup**:
- Create a cron Automation in `#vendor-payment` matching the team's approved morning schedule and IANA timezone (for example `0 9 * * 1-5`, `America/Los_Angeles` or `Asia/Singapore`).
- Always invoke `await runDailyPendingDigest();` at the bottom of the saved Automation script.
- This Automation is strictly read-only on the Vendor Payments ledger: it never modifies payment statuses, never approves requests, and never initiates transfers.

**Rehearsal (`DRY_RUN=1`)**:
- Run once manually while `DRY_RUN=1`. On an empty ledger, the script logs `"No pending vendor payments today."` and exits early; once at least one synthetic open or mismatch payment exists, confirm the log prints the exact counts across all five priority buckets (`mismatch`, `card_checkout`, `awaiting_approval`, `needs_info`, `in_flight`) and posts nothing to the Room yet.
- Share the sample digest preview with the team; after approval, switch `DRY_RUN=0` and leave the cron enabled.

### 3. `creator-payments-sync.ts` (when Creator Payments is installed)

| Constant / Env var | Placeholder in template | What to put |
|---|---|---|
| `KYLON_WORKSPACE_ID` | `__WORKSPACE_ID__` | Current Kylon workspace ID |
| `CREATOR_APP_HOME_ROOM_ID` | `__CREATOR_APP_HOME_ROOM_ID__` | Room ID where the Creator Payments App lives |
| `CREATOR_PAYMENT_ROOM_ID` | `__CREATOR_PAYMENT_ROOM_ID__` | Delivery Room ID (for example `#creator-payments`) where one-thread-per-creator threads are posted |
| `CREATOR_PAYMENTS_APP_ID` | `__CREATOR_PAYMENTS_APP_ID__` | App ID of your deployed Creator Payments App |
| `CREATOR_SYNC_CUTOFF_ISO` | `"2026-01-01T00:00:00Z"` | ISO timestamp cutoff so older historical records are ignored |
| `CREATOR_NOTIFY_USER_IDS` | `__NOTIFY_USER_ID_1__,__NOTIFY_USER_ID_2__` | Comma-separated workspace user IDs of campaign/AP owners added as thread participants |
| `DRY_RUN` | defaults to `true` unless `"0"` | Keep `"1"` for rehearsal; set `"0"` after reviewing dry-run output |

**Trigger setup**:
- Create a cron Automation in `#creator-payments` (for example `*/15 * * * *`).
- Always invoke `await runCreatorPaymentsSync();` at the bottom of the saved Automation script.

**Rehearsal (`DRY_RUN=1`)**:
- Run once manually while `DRY_RUN=1` (ideally with one synthetic creator submission from your smoke test).
- Confirm the Agent running this Automation is listed in the Creator Payments App's `PAYMENT_ADMIN_IDS` (otherwise reading payout details returns 403 `admin_only`).
- Confirm the log shows one `[DRY_RUN] threadPost` per expected thread with field lengths only (no creator names, emails or payout fields), the final summary counts match the synthetic submissions, and zero live Room posts. Live thread messages still mask account numbers (`ending XXXX`).
- Share the summary with the team; after approval, switch `DRY_RUN=0` and leave the cron enabled.

## Troubleshooting without creating duplicate transfers

- **Webhook failed to update a ticket**: inspect the Automation run log and `GET /api/payments/{id}` first. Because `POST /api/payments/airwallex-events` is idempotent on `(transfer_id, event_at)` and rejects stale events, you can safely reconcile status through the ledger API without re-initiating any bank transfer.
- **Daily digest did not post**: check if the Automation was paused or if `VENDOR_PAYMENTS_APP_ID` is unreachable; never transcribe payment lists manually into chat.
- **Creator thread duplicated**: check Automation state (`state.get` / `state.set`) for the handle key before re-running; never delete existing payout records to fix thread mapping.
