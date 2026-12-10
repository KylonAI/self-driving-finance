# Self-Driving Finance

An open-source accounts payable (AP) and creator payout operating system for [Kylon](https://kylon.io?utm_source=github&utm_medium=referral&utm_campaign=self-driving-finance) (with Skills also installable in Claude Code and Codex).

Instead of pasting invoices into spreadsheets and chasing approvals across DMs, teammates drop an invoice, screenshot, or payment link into one thread. An AP Agent with **zero payment credentials** checks the company registry, screens for cross-channel duplicates, collects corridor-specific bank details, and posts one approval card. Only after designated humans approve in person does a restricted Finance Agent execute the bank transfer, and Airwallex webhooks reconcile receipts back into both the ledger and the originating thread.

![Vendor Payments Ledger](docs/screenshots/vendor-payments-ledger.png)

## What this repo gives you

1. **Two-agent separation of duties**:
   - **AP Agent (`no payment keys`)**: handles intake, public company registry checks, cross-channel duplicate checks (including transfers still `IN_APPROVAL`, `SCHEDULED`, or `PROCESSING`), 14-corridor beneficiary field collection, single/dual approval cards, and ledger updates.
   - **Finance Agent (`restricted execution`)**: holds banking API access (for example Airwallex) and only executes requests carrying verified in-person approval matching the exact payee, amount, currency, paying entity, and rail.
2. **Two full Kylon App templates (empty schema, zero real data)**:
   - **Vendor Payments (`skills/vendor-payments-template-source/`)**: external vendor bank-detail and invoice intake form (`/vendor`), private AP verification inbox (`/inbox`), payment request ledger (`/payments`), in-person threshold approval controls (`< USD 1,000` single approval; `>= USD 1,000` dual approval), and an idempotent Airwallex webhook reconciliation endpoint (`POST /api/payments/airwallex-events`).
   - **Creator Payments (`skills/creator-payments-template-source/`)**: public creator payout form (`/payment`) with corridor validation (bank transfer, Stripe invoice, and mandatory PayPal invoice routing for India-based creators), live post submission (`/post`), UGC tax/sanctions checks (`/ugc/[token]`), and a team tracking board (`/team`).
3. **Production AP Skill, 14-corridor bank matrix, and real pitfalls checklist (`skills/self-driving-finance-practice/`)**:
   - `SKILL.md` plus four field-tested references (`approval-and-routing.md`, `payee-corridors.md`, `payment-pitfalls.md`, `creator-payouts.md`) covering US ACH `Checking/Savings`, Wise/Payoneer routing, Hong Kong USD SWIFT rules, India RBI purpose codes (`P1007`), Stripe card FX booking, RFI holds, and duplicate-payment prevention.
4. **Three sanitized TypeScript Automation templates (`skills/self-driving-finance-practice/code/automations/`)**:
   - `airwallex-webhook-sync.ts`: writes verified transfer events back to the Vendor Payments App (`event_at` monotonic ordering) and posts deduplicated status cards into the originating payment thread.
   - `daily-pending-digest.ts`: reads open requests and reconciliation mismatches every morning, prioritizes blockers into buckets, and posts one read-only digest card.
   - `creator-payments-sync.ts`: groups creator payout submissions and live post links into one thread per handle and updates the thread title as status progresses.

## Security warning: Connections and bank-side approval

> **IMPORTANT: Never rely on agent prompts, Skills, or chat approval cards as your only financial limit.**
>
> Before connecting any live banking or payout account to your Finance Agent, **set the limits at the bank, not in a prompt**: give the Finance Agent a scoped API key that can only call the APIs it needs (for example payees and transfers), and turn on the bank's transfer approval workflow for API-initiated transfers, so any transfer at or above the amount you set has to be approved in the bank's own app (for Airwallex, the Airwallex app). An API key limits which APIs can be called, not how much can be sent; the amount gate is the approval workflow. Without it, a bug, misconfigured rule, or prompt injection could attempt an oversized or duplicate transfer.

| Component | Connections required | Required provider-side boundary |
|---|---|---|
| **AP Agent** | None for banking (Room + Vendor Payments App API only) | Zero payment credentials, zero bank API keys |
| **Finance Agent** | Banking payout API (for example Airwallex), restricted to authorized approvers | **Scoped API key limited to the APIs it needs**, plus the bank's transfer approval workflow covering API-initiated transfers (approval in the bank's app at or above your set amount) |
| **Airwallex Webhook Automation** | Inbound signed webhook + Vendor Payments App API | Webhook signing secret only; no transfer creation scope |
| **Company card invoices (Stripe / PayPal)** | None (never connect an auto-checkout card credential) | Executed manually by an authorized human cardholder on a capped corporate card |

## Screenshots (synthetic demo data)

| Vendor intake form (`/vendor`) | Creator payout portal (`/payment`) |
|---|---|
| ![Vendor Intake Form](docs/screenshots/vendor-intake-form.png) | ![Creator Payout Portal](docs/screenshots/creator-payout-form.png) |

![Creator Payments Team Board](docs/screenshots/creator-payments-board.png)

## Repository layout

```text
.
├── docs/screenshots/                              # 2x screenshots captured from synthetic test Apps
├── skills/
│   ├── install-finance/
│   │   ├── SKILL.md                               # 4-phase guided setup (Ask, Design, Build Apps, Build Workflows)
│   │   └── references/
│   │       ├── interview-cards.md                 # Ready-made Kylon UI cards (interview, plan sign-off, bank approval and go-live gates)
│   │       └── workflow-setup.md                  # Exact placeholder & DRY_RUN rehearsal playbook for all 3 Automations
│   ├── self-driving-finance-practice/
│   │   ├── SKILL.md                               # Agent operating manual + connection security rules
│   │   ├── references/
│   │   │   ├── approval-and-routing.md            # Two-agent separation, thresholds, single-card policy
│   │   │   ├── payee-corridors.md                 # 14 international bank corridors + entity routing
│   │   │   ├── payment-pitfalls.md                # Real channel and country failure modes
│   │   │   └── creator-payouts.md                 # Post-first creator payout and India PayPal routing
│   │   ├── prompts/
│   │   │   └── daily-pending-digest.md            # Morning digest prompt for the AP Agent
│   │   ├── code/automations/
│   │   │   ├── airwallex-webhook-sync.ts          # Webhook reconciliation + thread receipt cards
│   │   │   ├── daily-pending-digest.ts            # Paginated open + mismatch digest card builder
│   │   │   ├── creator-payments-sync.ts           # One-thread-per-creator sync
│   │   │   └── kylon-workflow-sdk.d.ts            # Ambient SDK types for strict tsc checks
│   │   └── tests/automations.test.ts              # Unit tests for all three Automation templates
│   ├── vendor-payments-template-source/           # SKILL.md + full white-label Next.js App (11 migrations, 21 APIs, 92 tests)
│   └── creator-payments-template-source/          # SKILL.md + full white-label Next.js App (12 migrations, public forms, 71 tests)
└── .github/workflows/ci.yml                       # Runs unit tests, contract validation, and strict tsc
```

## Set it up for your team or client

### Guided setup with an Agent (recommended)

1. [Create a Kylon workspace](https://kylon.io/?utm_source=github&utm_medium=referral&utm_campaign=self-driving-finance) (or open an existing one).
2. Download this repo and add the four folders under `skills/` as workspace Skills (`install-finance`, `self-driving-finance-practice`, `vendor-payments-template-source`, and `creator-payments-template-source`).
3. In the Room where AP should run, tell your Agent:
   > `"Set up our vendor and creator payments with the install-finance skill."`
4. The Agent runs a structured four-phase setup:
   - **Ask**: sends three short interactive cards covering modules, paying entities, brand name, approvers, thresholds, payment rails, and Automation schedules.
   - **Design**: summarizes the complete architecture and security boundaries on one approval card. Nothing is created, connected, or scheduled until you approve.
   - **Build Apps and Roles**: configures `#vendor-payment` (and optional `#creator-payments`), separates the zero-credential AP Agent from the restricted Finance Agent, deploys both generic white-label Apps with empty databases, and connects only a banking **sandbox** at this stage.
   - **Build and Rehearse Workflows**: creates each Automation from `code/automations/`, runs every one in `DRY_RUN=1` first so you inspect zero-write logs (counts only, no payee data), and switches to `DRY_RUN=0` only after your sign-off.
   - **Go live**: after a full sandbox rehearsal, a finance owner confirms the scoped API key and the bank-side approval workflow on the **Bank Approval card**, then approves a separate **Go-Live card**. Only then is the live bank account connected.

### Manual setup summary

1. **Create your rooms and two separate agents**
   - Create `#vendor-payment` (AP team + approvers + AP Agent + restricted Finance Agent) and optionally `#creator-payments` for creator campaigns.
   - Keep the Finance Agent restricted so only authorized approvers can trigger transfers. Give the AP Agent zero banking credentials.
2. **Deploy both Kylon custom Apps**
   - Follow `skills/vendor-payments-template-source/SKILL.md` to deploy Vendor Payments as a private Kylon custom App and configure:
     - `PAYMENT_APPROVERS_JSON` (for example `{"user_id1":"Approver 1","user_id2":"Approver 2"}`, matching `^user_[A-Za-z0-9]+$`)
     - `AP_AGENT_ID`, `FINANCE_AGENT_ID`, `AP_REMINDER_USER_ID`
     - `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_KYLON_WORKSPACE_ID`, `NEXT_PUBLIC_KYLON_ROOM_ID`, `NEXT_PUBLIC_ENTITY_US_LABEL`, `NEXT_PUBLIC_ENTITY_INTL_LABEL`
   - Follow `skills/creator-payments-template-source/SKILL.md` to deploy Creator Payments as a public Kylon custom App (post submissions are visible to workspace members; full payout details only to `PAYMENT_ADMIN_IDS`) and configure:
     - `PAYMENT_ADMIN_IDS`, `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_BILL_TO_NAME`, `NEXT_PUBLIC_CREATOR_SUPPORT_EMAIL`, `LAUNCH_POST_IDS`
3. **Install the Skill and Room Guideline**
   - Install `skills/self-driving-finance-practice/` on your AP Agent and copy the approval rules from `references/approval-and-routing.md` into your `#vendor-payment` room guideline.
4. **Connect a banking sandbox only**
   - Connect the sandbox / test-mode account of Airwallex (or your payout provider) exclusively to the Finance Agent. No live account yet.
5. **Deploy the Automations in `DRY_RUN` first**
   - Follow `skills/install-finance/references/workflow-setup.md` to replace every `__PLACEHOLDER__` in `code/automations/*.ts`.
   - Leave `DRY_RUN=1` (the default) for the first run, inspect logs to confirm expected counts and zero unwanted writes, then switch to `DRY_RUN=0`.
6. **Go live last**
   - After the sandbox rehearsal passes, verify that the Finance Agent's API key is scoped to the APIs it needs and that the bank's transfer approval workflow covers API-initiated transfers at or above your set amount, get a separate go-live approval from a finance owner, then connect the live account to the Finance Agent only.

## Local checks

```bash
# 1. Vendor Payments App (92 unit tests + contract/type check)
cd skills/vendor-payments-template-source
pnpm install --frozen-lockfile
KYLON_TEMPLATE_ALLOW_APP_ID_PLACEHOLDER=1 pnpm test
KYLON_TEMPLATE_ALLOW_APP_ID_PLACEHOLDER=1 pnpm validate:push

# 2. Creator Payments App (71 unit tests + contract/type check)
cd ../creator-payments-template-source
pnpm install --frozen-lockfile
pnpm test
KYLON_TEMPLATE_ALLOW_APP_ID_PLACEHOLDER=1 pnpm validate:push

# 3. Automation templates (strict tsc + 5 unit tests)
cd ../..
./skills/vendor-payments-template-source/node_modules/.bin/tsc -p skills/self-driving-finance-practice/tsconfig.json --noEmit
NODE_PATH=skills/self-driving-finance-practice/tests/stubs ./skills/vendor-payments-template-source/node_modules/.bin/tsx --test skills/self-driving-finance-practice/tests/automations.test.ts
```

## What has been tested

| Component | Check performed | Result |
|---|---|---|
| Vendor Payments App source | `pnpm test` + `pnpm validate:push` (placeholder and real App ID) | 92/92 unit tests passed; contracts and TypeScript clean |
| Vendor Payments fresh test App | Rebuilt from this package in Kylon; 19 end-to-end API checks through preview API only (small/large approval thresholds, 403 agent-approval block, legacy entity rejection, monotonic `event_at` Airwallex webhook updates, stale ignore, post-`PAID` reversal, 409 conflict guard) | 19/19 checks passed on synthetic data |
| Creator Payments App source | `pnpm test` + `pnpm validate:push` | 71/71 unit tests passed; contracts and TypeScript clean |
| Creator Payments fresh test App | Rebuilt from this package in Kylon; 10 end-to-end API checks through preview API only (US ACH, India PayPal invoice, Stripe invoice, 422 India bank-transfer block, 422 `paypal.me` block, 422 non-India PayPal block, live X post link, status update) | 10/10 checks passed on synthetic data |
| Automation templates (`code/automations/*.ts`) | Strict `tsc --noEmit` + unit tests + read-only `DRY_RUN` against live workspace ledgers (0 writes) | Strict type-check clean; 5/5 unit tests passed; read-only dry run verified on live open/mismatch and creator record schemas |
| Live bank transfer execution and live signed Airwallex webhook delivery | Not executed in tests (no live money moved and no real bank credentials included) | Verify in Airwallex sandbox first, with API-initiated transfers routed through the Airwallex approval workflow before live rollout |
| Live company-card Stripe / PayPal checkout | Not automated by design (human cardholder step) | Verify manually on a capped corporate card |

## Related Kylon open-source systems

- [KylonAI/self-driving-business](https://github.com/KylonAI/self-driving-business): hub of Kylon open-source business workflows
- [KylonAI/self-driving-crm](https://github.com/KylonAI/self-driving-crm): self-driving CRM App, intake rules, and follow-up clock
- [KylonAI/self-driving-growth](https://github.com/KylonAI/self-driving-growth): growth, launch, creator ops, ads, and reporting suite
- [KylonAI/self-driving-seo](https://github.com/KylonAI/self-driving-seo): Find, Draft, Publish, and Watch SEO operating loop

License: [MIT](LICENSE)
