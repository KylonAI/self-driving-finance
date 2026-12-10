# Manual setup

The faster paths are the one-click template and the guided setup in the [README](../README.md#get-started). Use these steps only if you want to wire everything by hand.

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
