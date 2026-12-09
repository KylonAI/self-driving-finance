---
name: set-up-finance
description: Set up a sandbox workflow for vendor bills, creator payouts, card receipts, payroll handoffs and reconciliation. Use when a team wants to test finance intake, approval, segregation of roles or receipt tracking.
---

# Set up a finance sandbox

1. Ask which payment categories and entities the finance owner wants to test. Keep the first run synthetic.
2. Assign separate intake/review and payment execution roles. Do not give the review agent bank access. Have people approve amounts, recipients and policy changes.
3. Read [pilot checks](references/pilot-checks.md). If the repo is available, run its `finance_demo.py` with the sample events. Otherwise walk one synthetic invoice through the same checkpoints. State which form of test ran.
4. Review pending items in the same thread as each invoice. Stop on a mismatch, missing receipt or missing approval. Keep payroll and tax filing with the external owner.
5. Do not create real payment instructions, deploy a public intake form, install a live Automation or request secrets under this Skill. Before real use the finance owner must confirm the intended scope and independent release controls.
