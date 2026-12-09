# Self-driving Finance

Put an invoice in a thread. See who needs to approve it, what is ready to pay, and which receipts do not match. This starter kit shows how to set up that loop without giving the agent that reviews invoices access to funds.

**Start with the offline demo.** It uses synthetic data, needs no credentials and cannot move money. Provider integrations, public forms and Kylon Automations are setup templates, not installed services.

## Quick start

Requires Python 3.10+ and no third-party packages. From the repo root:

```sh
python3 finance_demo.py
python3 -m unittest discover -s tests -v
```

The replay prints a payment board, an event log and a digest of open items. The sample closes one vendor transfer, one creator payout and one card receipt, flags an agency receipt mismatch, leaves a creator invoice waiting for a post check, and records a payroll handoff without marking it paid.

## What is inside

| Scenario | What the demo shows |
| --- | --- |
| Vendor and agency bills | Detect duplicate invoices; require one reviewer or two distinct reviewers before a simulated transfer. |
| Creator payouts | Check the post. An already agreed, verified demo bill below the sample threshold can skip per-item approval. An unverified post blocks release. |
| Company cards and renewals | Track a subscription invoice and let the assigned cardholder record a receipt instead of sending a transfer. |
| Payroll | Record a manual handoff to a payroll provider after approval. No employee data, payroll processing, filing or payout. |
| Reconciliation and accounting | Match receipt amount and currency, ignore repeated receipts and keep mismatches open. The daily digest shows what still needs attention. The accounting and tax handoff is documented, not automated. |

## Set it up for a team

1. Add [`skills/set-up-finance`](skills/set-up-finance/) as a Kylon Skill, or point your own agent at it.
2. Start in a sandbox with the [intake and board templates](templates/intake-and-board.md), the [daily digest](templates/daily-digest.md), and the [receipt reconciliation template](templates/receipt-reconciliation.md). These are setup instructions, not importable Apps or live webhook endpoints.
3. Assign separate review and execution roles. Confirm approval rules, restricted data access and the provider's own release controls before any pilot. Leave automatic release off by default in a new deployment.

## What has been tested

The offline replay and tests cover sample routing, duplicate invoices, separate approvers, role checks, receipts, discrepancies and the open-items digest. Demo actor names are labels, not authenticated identities. A sample creator exception is not a recommended default or a substitute for the bank's controls. No account, webhook, network service, real transfer, payroll or accounting integration has been tested by this kit.

Related: [Self-driving Growth](https://github.com/KylonAI/self-driving-growth/blob/main/README.md), [Self-driving CRM](https://github.com/KylonAI/self-driving-crm/blob/main/README.md) and [Self-driving Business](https://github.com/KylonAI/self-driving-business/blob/main/README.md).

Use synthetic data in issues and pull requests. Do not include bank details, employee data, customer data, workspace IDs or secrets. [MIT license](LICENSE).
