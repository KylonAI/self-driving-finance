# Local checks and test results

CI runs the same checks on every push (`.github/workflows/ci.yml`).

## Run the checks locally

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
