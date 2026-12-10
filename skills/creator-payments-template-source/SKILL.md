---
name: creator-payments-template-source
description: Source code of the generic white-label Creator Payments Kylon custom App (12 schema migrations, public creator payout form with bank/Stripe/India-PayPal corridor validation, published post link intake, UGC tax and sanctions screening, and workspace-gated team status board) plus the exact steps to deploy it with an empty database. Use together with the install-finance skill after the team approves the setup plan.
---

# Creator Payments Template Source

The Next.js App source sits directly in this directory (`app/`, `components/`, `db/`, `lib/`, `scripts/`). Build it only when Creator Payments is included in the approved setup plan from `skills/install-finance/SKILL.md` (step 4). Never pre-populate real creator handles, emails, or bank details.

## Prerequisites

- An approved setup plan from `install-finance` naming:
  - Target Room ID where the App lives
  - Payment admin user IDs (`PAYMENT_ADMIN_IDS`)
  - Brand display name (`NEXT_PUBLIC_BRAND_NAME`), legal Bill-To entity (`NEXT_PUBLIC_BILL_TO_NAME`, `NEXT_PUBLIC_BILL_TO_LINE1`, `NEXT_PUBLIC_BILL_TO_LINE2`, `NEXT_PUBLIC_BILL_TO_LINE3`), and creator support email (`NEXT_PUBLIC_CREATOR_SUPPORT_EMAIL`)

## Deployment steps

1. Read `TEMPLATE_GUIDE.md` and your Kylon `build-app` and `deploy-app` skills before making changes.
2. Create a new Kylon custom App named **Creator Payments** in the target Room with its first draft (`custom_app` runtime, lowercase project slug such as `creator-payments`), then provision its PostgreSQL database (`app db provision`).
3. Copy the App source from this folder into the draft checkout while keeping the checkout's own `.git` directory and excluding `SKILL.md`, `node_modules`, and `.next`.
4. Configure the App's environment variables (`app env set`):
   - `PAYMENT_ADMIN_IDS`: comma-separated workspace user and Agent IDs of the finance roles. Only they can read full payout details (`/api/payment-details`, `/team` payment list and detail pages), `/team/board` and `/team/match`. Include the Agent that runs the Creator Payments Thread Sync Automation. Other workspace members see post submissions only.
   - `NEXT_PUBLIC_BRAND_NAME`: company or brand name shown in the neutral white-label header (defaults to `Creator Payments`)
   - `NEXT_PUBLIC_BILL_TO_NAME`, `NEXT_PUBLIC_BILL_TO_LINE1`, `NEXT_PUBLIC_BILL_TO_LINE2`, `NEXT_PUBLIC_BILL_TO_LINE3`: legal company name and billing address shown on Stripe/PayPal invoice instructions and generated creator invoice PDFs
   - `NEXT_PUBLIC_CREATOR_SUPPORT_EMAIL`: support email shown on the invoice Bill-To box (for example `creators@acme.example`)
   - `LAUNCH_POST_IDS`: optional comma-separated X post IDs if using the live launch quote matcher
   - `VP_TICKETS_SINCE`: optional ISO date cutoff (`YYYY-MM-DD`) for mirrored Vendor Payments tickets on `/team/board`
5. Run `pnpm install --frozen-lockfile`, `pnpm test`, and `KYLON_APP_ID=<app_id> KYLON_APP_BASE_URL=<app_url> pnpm validate:push` (using the App ID and URL from `app show`). Fix any validation errors without changing the database schema or removing corridor validation rules.
6. Push the draft (`app push`) and wait for the preview deployment to reach `READY`. Confirm the database starts empty (migrations create tables only; zero real creator rows).
7. Share the draft link with the human owner for review and publishing (never auto-publish without human confirmation). When ready for external creators, the owner sets App visibility to **public** (post submissions under `/team` are gated by Kylon workspace membership; payout details, board and match by `PAYMENT_ADMIN_IDS`).
8. Return to `skills/install-finance/SKILL.md` step 10 to set up and dry-run `creator-payments-sync.ts`.
