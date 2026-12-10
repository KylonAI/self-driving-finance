# Connection list

Every outside service the system talks to, who holds the credential, and the narrowest access it needs. The rule behind the list: the AP agent holds nothing that can move money, and the bank, not a prompt, enforces the money limit.

| # | Connection | Used by | Needed for | Narrowest access | Required? | Swap for |
|---|---|---|---|---|---|---|
| 1 | Bank payout API (Airwallex in the sources) | Finance agent only | Create payees and transfers (workflow 2) | API key scoped to payees and transfers; the bank's transfer approval workflow turned on for API-initiated transfers above your amount | Yes, for bank payouts | Mercury, Ramp, Brex, Wise Business, or any bank with a transfer API and approval rules |
| 2 | Bank webhook | Webhook job | Status and receipts (workflow 3) | Webhook signing secret only; no transfer scope | Yes, with 1 | Polling the bank's transfer list on a schedule |
| 3 | Bank read-only API | AP agent (optional) | Duplicate check against transfers in approval, scheduled or processing | Read-only key, or a daily export | Recommended | Bank CSV export |
| 4 | Chat (threads and messages) | AP agent, Finance agent, all jobs | Intake, approval messages, receipts, digest, creator threads | Post and read in the finance channels only | Yes | Slack, Microsoft Teams, Discord, or email threads |
| 5 | Sign-in (SSO) | Both Apps | Team member, approver and payment admin checks | Read user id and group membership | Yes | Google Workspace, Okta, Microsoft Entra, Auth0, Clerk |
| 6 | Postgres | Both Apps | All records | One database user per App | Yes | Any Postgres 14+ (Neon, Supabase, RDS, local) |
| 7 | File storage | Vendor Payments | Invoices (PDF, PNG, JPEG, 3 MB max) | Write and read one bucket | Optional (the sources store invoices in Postgres) | S3, GCS, R2 |
| 8 | Agent runtime and model | AP agent, Finance agent | Reading invoices, checks, drafting messages | Per-agent tool lists matching this table | Yes | Claude Code, Codex, OpenAI or Anthropic API with your own tool calls |
| 9 | Public company registers | AP agent | Verify the payee exists | Public web access | Recommended | UK Companies House API, US state registries, OpenCorporates |
| 10 | OFAC sanctions list | Creator Payments | Screen UGC creators (`/ugc/[token]`) | Public download from `sanctionslistservice.ofac.treas.gov` | Only for UGC payouts | Any sanctions screening service |
| 11 | X public post check | Creator Payments | Check a creator's post is live and quotes the launch post (`/team/match`) | Public embed endpoint, no key | Only for X creator campaigns | X API, or manual check |
| 12 | Company card (Stripe and PayPal invoices) | A human cardholder | Pay creator and software invoices | **No connection.** A person pays on a capped corporate card | Optional | |

## Who holds what

| Holder | Holds | Never holds |
|---|---|---|
| AP agent | Chat (4), App API as a non-approver, registers (9), optional bank read-only (3) | Bank payout key (1), card details (12), approver rights |
| Finance agent | Bank payout key (1), chat (4), App API read | Approver rights, rights to edit payee details |
| Webhook job | Webhook secret (2), calls only the App's bank-event endpoint (`POST /api/payments/airwallex-events`) | Bank payout key |
| Digest and creator sync jobs | App API read (creator sync needs payment admin), chat post | Any bank or card credential |
| Approvers | SSO account listed as approver | |
| Cardholder | The capped company card | |

## Before connecting the live bank

1. Run workflows 1 to 3 end to end on the bank's sandbox with made-up data.
2. Confirm the payout key cannot do anything beyond payees and transfers.
3. Confirm the bank's own approval workflow covers API-initiated transfers at or above your amount, and that a test transfer above it waits for approval in the bank's app.
4. Have a finance owner approve connecting the live account, separately from the sandbox sign-off.
