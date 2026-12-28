# Self-Driving Finance

Accounts payable and creator payouts run by AI agents. People approve, the bank enforces the limits.

[![Watch the 38-second intro to Self-driving Finance on YouTube](docs/intro.gif)](https://www.youtube.com/watch?v=Am8jFYcBjF0)

Watch the [38-second intro on YouTube](https://www.youtube.com/watch?v=Am8jFYcBjF0).

[![New to Kylon: sign up with the Finance template](https://img.shields.io/badge/New_to_Kylon-111111?style=for-the-badge)](https://app.kylon.io/sign-up?redirect=/launch/lp:agent-finance) [![Use with Kylon: guided setup in your workspace](https://img.shields.io/badge/Use_with_Kylon-555555?style=for-the-badge)](#option-2-guided-setup-in-your-kylon-workspace)

<sub>Not using Kylon? <a href="without-kylon/">Build it without Kylon</a></sub>

An open-source accounts payable (AP) and creator payout operating system for [Kylon](https://kylon.io?utm_source=github&utm_medium=referral&utm_campaign=self-driving-finance), with Skills also installable in Claude Code and Codex.

Instead of pasting invoices into spreadsheets and chasing approvals across DMs, teammates drop an invoice, screenshot, or payment link into one thread. An AP Agent with **zero payment credentials** checks the company registry, screens for cross-channel duplicates, collects corridor-specific bank details, and posts one approval card. Only after designated humans approve in person does a restricted Finance Agent execute the bank transfer, and Airwallex webhooks reconcile receipts back into both the ledger and the originating thread.

![Vendor Payments ledger with synthetic demo data](docs/screenshots/vendor-payments-ledger.png)

## Get started

Pick the path that fits you:

| You are | Start here | What you get |
|---|---|---|
| New to Kylon | **[Sign up with the Finance template](https://app.kylon.io/sign-up?redirect=/launch/lp:agent-finance)** | Your new workspace comes with the Finance template. [Details](#option-1-new-to-kylon-sign-up-with-the-finance-template) |
| Already on Kylon | [Set up in your Kylon workspace](#option-2-guided-setup-in-your-kylon-workspace) | Guided setup with the `install-finance` Skill. |
| Not using Kylon | [Build it without Kylon](without-kylon/) | App logic, table design, workflows and connection list for your own stack. [Details](#option-3-build-it-without-kylon) |

### Option 1: New to Kylon? Sign up with the Finance template

1. [Sign up with the Finance template](https://app.kylon.io/sign-up?redirect=/launch/lp:agent-finance). After you create your account, the Finance template is installed in your new workspace. Already have an account? Open [app.kylon.io/launch/lp:agent-finance](https://app.kylon.io/launch/lp:agent-finance) instead. One click opens a finance Room, and the agent sets it up with you one step at a time.
2. **Connect your bank.** Airwallex, Mercury, Ramp or Brex, with a key that can only create payees and transfers.
3. **Turn on approval at the bank.** An approval policy for API payments. Nothing runs, not even the test, until you confirm it.
4. **Set your limit and run a $1 test.** Below your limit one approver, at or above it two. The $1 test moves no money.

You end with an Accounting Agent with no bank access (the AP Agent below), a Payment Agent that holds the bank connection (the Finance Agent below), a Vendor Payments ledger and a Finance Dashboard.

### Option 2: Guided setup in your Kylon workspace

For teams already on Kylon, or who want to drive setup from Claude Code or Codex connected to a Kylon workspace.

1. Open your Kylon workspace (new here? use Option 1 instead).
2. Download this repo and add the four folders under `skills/` as workspace Skills (`install-finance`, `self-driving-finance-practice`, `vendor-payments-template-source`, and `creator-payments-template-source`).
3. In the Room where AP should run, tell your Agent:
   > `"Set up our vendor and creator payments with the install-finance skill."`
4. The Agent runs a structured four-phase setup:
   - **Ask**: sends three short interactive cards covering modules, paying entities, brand name, approvers, thresholds, payment rails, and Automation schedules.
   - **Design**: summarizes the complete architecture and security boundaries on one approval card. Nothing is created, connected, or scheduled until you approve.
   - **Build Apps and Roles**: configures `#vendor-payment` (and optional `#creator-payments`), separates the zero-credential AP Agent from the restricted Finance Agent, deploys both generic white-label Apps with empty databases, and connects only a banking **sandbox** at this stage.
   - **Build and Rehearse Workflows**: creates each Automation from `code/automations/`, runs every one in `DRY_RUN=1` first so you inspect zero-write logs (counts only, no payee data), and switches to `DRY_RUN=0` only after your sign-off.
   - **Go live**: after a full sandbox rehearsal, a finance owner confirms the scoped API key and the bank-side approval workflow on the **Bank Approval card**, then approves a separate **Go-Live card**. Only then is the live bank account connected.

**Using Claude Code or Codex?** Install the Skills with one command:

```bash
npx skills add KylonAI/self-driving-finance
```

Your agent also needs a Kylon workspace to build in. If it isn't connected to one yet, tell it: "Read https://kylon.io/SKILL.md and connect me to Kylon."

Prefer to wire it by hand in Kylon? See [docs/manual-setup.md](docs/manual-setup.md).

### Option 3: Build it without Kylon

Don't want to use Kylon? The [`without-kylon/`](without-kylon/) folder lays out the whole system so you can rebuild it on your own database, web framework, chat tool and agent runtime:

- [README](without-kylon/README.md): how the system fits together, table design diagrams, roles and build order.
- [apps.md](without-kylon/apps.md): App logic. Both Apps, every page, every table with its key fields, status machines and the approval rule.
- [workflows.md](without-kylon/workflows.md): workflow design. Trigger, steps, output and idempotency key for each of the six workflows.
- [connections.md](without-kylon/connections.md): connection list. Every outside service, who holds the credential and the narrowest access it needs.

The SQL in `skills/*/db/migrations/` runs as is on any Postgres 14+, and the practice Skill in `skills/self-driving-finance-practice/` (approval rules, 14 bank corridors, payment pitfalls) works with any agent.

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
├── without-kylon/                                 # Build it on your own stack, no Kylon needed
│   ├── README.md                                  # How it fits together, table design diagrams, build order
│   ├── apps.md                                    # App logic: pages, tables, statuses, approval rule
│   ├── workflows.md                               # Six workflows: trigger, steps, output, idempotency
│   └── connections.md                             # Every outside service, who holds the key, narrowest access
├── docs/
│   ├── intro.gif                                  # Intro clip from the film (links to the YouTube intro)
│   ├── manual-setup.md                            # Step-by-step manual setup, if you skip the guided install
│   ├── testing.md                                 # Local checks and what has been tested
│   └── screenshots/                               # 2x screenshots captured from synthetic test Apps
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

## Tests

Both Apps and the Automation templates ship with unit tests, contract checks and strict type checks, and each App was rebuilt from this package and checked end to end on synthetic data. Commands and results: [docs/testing.md](docs/testing.md).

## Use it without Kylon

Kylon is the fastest way to run Self-Driving Finance, but it is not required. The design is open: if you would rather build on your own database, web framework, chat tool and agent runtime, start with [`without-kylon/`](without-kylon/).

- **What you can reuse as is:** the SQL migrations in `skills/*/db/migrations/` (plain Postgres 14+), the practice Skill in `skills/self-driving-finance-practice/` (approval rules, 14 bank corridors, payment pitfalls), and the Automation sources as a reference implementation.
- **What you replace:** sign-in (your SSO), chat threads and approval messages (Slack, Teams or email), and the agent runtime. [`without-kylon/README.md`](without-kylon/README.md#what-to-replace-what-to-keep) lists each piece.
- **What you keep no matter the stack:** an AP agent with no bank credentials, a Finance agent with a scoped bank key, and the bank's own approval workflow as the real money limit.

## Bring Antigravity CLI (`agy`) or your own coding agent

You can bring a local CLI agent such as [Google Antigravity CLI (`agy`)](https://kylon.io/bring-your-own-agent/antigravity-cli), Claude Code, or Codex into a Kylon workspace through `Invite your agent` to help with setup and zero-credential AP Agent intake and verification in shared rooms while keeping your local files and provider subscription on your machine. Live payout execution remains restricted to the dedicated Finance Agent with provider-side hard caps and human approval, and company-card checkout stays human-only. Teammates can `@mention` your connected agent in rooms. See the [Antigravity CLI setup docs](https://docs.kylon.io/agents/antigravity-cli), [Bring Your Own Agent](https://kylon.io/bring-your-own-agent), and the [Self-Driving Finance overview](https://kylon.io/lp/self-driving-finance).

## Related Kylon open-source systems

- [KylonAI/self-driving-business](https://github.com/KylonAI/self-driving-business): hub of Kylon open-source business workflows
- [KylonAI/self-driving-crm](https://github.com/KylonAI/self-driving-crm): self-driving CRM App, intake rules, and follow-up clock
- [KylonAI/self-driving-growth](https://github.com/KylonAI/self-driving-growth): growth, launch, creator ops, ads, and reporting suite
- [KylonAI/self-driving-seo](https://github.com/KylonAI/self-driving-seo): Find, Draft, Publish, and Watch SEO operating loop


License: [MIT](LICENSE)
