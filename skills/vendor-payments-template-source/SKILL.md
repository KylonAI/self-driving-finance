---
name: vendor-payments-template-source
description: Source code of the generic white-label Vendor Payments Kylon custom App (12 schema migrations, 22 documented API routes, external vendor intake form, private AP inbox, payment request ledger, in-person threshold approval controls, and idempotent Airwallex webhook reconciliation) plus the exact steps to deploy it into a Room with an empty database. Use together with the install-finance skill after the team approves the setup plan.
---

# Vendor Payments Template Source

The Next.js App source sits directly in this directory (`app/`, `components/`, `db/`, `lib/`, `scripts/`). Build it only after the team approves the setup plan in `skills/install-finance/SKILL.md` (step 4). Never pre-populate real vendor records, bank details, or real workspace IDs.

## Prerequisites

- An approved setup plan from `install-finance` naming:
  - Target AP Room ID (for example `#vendor-payment`)
  - Designated human approvers (`PAYMENT_APPROVERS_JSON`, keys matching `^user_[A-Za-z0-9]+$`)
  - Separate AP Agent ID (`AP_AGENT_ID`) and restricted Finance Agent ID (`FINANCE_AGENT_ID`)
  - Brand display name (`NEXT_PUBLIC_BRAND_NAME`) and paying entity labels (`NEXT_PUBLIC_ENTITY_US_LABEL`, `NEXT_PUBLIC_ENTITY_INTL_LABEL`)

## Deployment steps

1. Read `TEMPLATE_GUIDE.md` and your Kylon `build-app` and `deploy-app` skills before making changes.
2. Create a new private Kylon custom App named **Vendor Payments** in the target AP Room with its first draft (`custom_app` runtime, lowercase project slug such as `vendor-payments`), then provision its PostgreSQL database (`app db provision`).
3. Copy the App source from this folder into the draft checkout while keeping the checkout's own `.git` directory and excluding `SKILL.md`, `node_modules`, and `.next`.
4. Configure the App's environment variables (`app env set`):
   - `PAYMENT_APPROVERS_JSON`: JSON map of human approver user IDs to display names, for example `{"user_approver1":"Alex Chen","user_approver2":"Sam Patel"}`
   - `AP_AGENT_ID`: workspace agent ID of the AP Agent (holds zero banking credentials)
   - `FINANCE_AGENT_ID`: workspace agent ID of the restricted Finance Agent
   - `AP_REMINDER_USER_ID`: workspace user ID notified when an external vendor submits bank details on `/vendor`
   - `NEXT_PUBLIC_BRAND_NAME`: company or brand name shown in the top-left header (defaults to `Vendor Payments`)
   - `NEXT_PUBLIC_KYLON_WORKSPACE_ID` and `NEXT_PUBLIC_KYLON_ROOM_ID`: current workspace and AP Room IDs for deep links
   - `NEXT_PUBLIC_ENTITY_US_LABEL` and `NEXT_PUBLIC_ENTITY_INTL_LABEL`: display names for your two paying entities (or leave one label matching your single entity)
   - Optional: `FIN_INTAKE_WEBHOOK_URL` (Finance Agent handoff webhook URL if using automated webhook handoff) and `NEXT_PUBLIC_VENDOR_INTAKE_THREAD_URL` (optional vendor-intake discussion link shown on `/inbox/[id]`)
   - Approvers and the dual-approval limit can also be saved after the App is live, with `PUT /api/settings/approval` or on the App's Settings page. Saved settings replace `PAYMENT_APPROVERS_JSON`, `AP_AGENT_ID` and the USD 1,000 default. An Agent can save them once, from what a person answered; after that only an approver can change them, in the App itself.
5. Run `pnpm install --frozen-lockfile`, then run tests and push validation with this App's real ID and URL from `app show`: `KYLON_APP_ID=<app_id> KYLON_APP_BASE_URL=<app_url> pnpm test` and `KYLON_APP_ID=<app_id> KYLON_APP_BASE_URL=<app_url> pnpm validate:push`. Fix any validation errors without weakening approval guards or migration checksums.
6. Push the draft (`app push`) and wait for the preview deployment to reach `READY`. Confirm the database starts empty (`db/migrations/` creates tables only; zero real records).
7. Share the draft link with the human owner for review and publishing (never auto-publish without human confirmation). Keep visibility **private** (Room members only; `/vendor` handles external submissions safely through its public form route when enabled).
8. Return to `skills/install-finance/SKILL.md` step 7 (sandbox banking only) and the Automation steps; live banking is connected only at step 12 after bank-side approval is verified and go-live is approved separately.
