# Daily Pending Vendor Payments Digest

Run every morning (for example 10:00 local time) as the AP Agent in `#vendor-payment`.

## Goal

Post one read-only summary card listing every unfinished payment request and every reconciliation mismatch, stating clearly where each payment is blocked and who acts next. This digest is strictly read-only: it never approves, pays, hands off to the Finance Agent, or changes approval policy.

## Steps

1. Read the Vendor Payments App (`__VENDOR_PAYMENTS_APP_ID__`):
   - `GET /api/payments?view=open` (all `requested`, `needs_info`, `awaiting_approval`, `approved`, `in_transit`, `failed` requests)
   - `GET /api/payments?view=mismatch` (paid or in-transit requests with reconciliation discrepancies)
   - Paginate through `next_cursor` until every record is fetched. If the App cannot be reached, stop and post one line noting that today's digest was skipped because the ledger was unreachable.
2. For each record with a `thread_root_id`, inspect the latest messages in its originating thread. If the thread contains newer facts (for example a card checkout receipt already posted or missing details supplied), use the thread's latest status rather than stale ledger text. If the thread cannot be read, fall back to the ledger's `next_step` and note `thread unread`.
3. Build one row per payment:
   - **Payment**: payee name linked to its originating thread (`/workspaces/__WORKSPACE_ID__/rooms/__VENDOR_PAYMENT_ROOM_ID__/threads/<thread_root_id>`)
   - **Amount**: currency and amount
   - **Blocked on**: one concise sentence covering approval state and the key blocker
   - **Next step**: named human owner or `Needs Finance Agent check` (never reveal full bank account numbers, mask to last 4 digits at most; never label a company-card payment as waiting for the Finance Agent)
4. Sort rows with the most urgent human-actionable items and oldest stalls first.
5. Post one read-only UI card in `#vendor-payment` containing:
   - Header item: `Pending vendor payments | M/D` with subtitle `N open + M mismatches`
   - Up to 4 summary stats buckets (for example `Waiting for card checkout`, `Waiting for details`, `Waiting for approval`, `Reconciliation mismatch`)
   - Compact table (`Payment` / `Amount` / `Blocked on` / `Next step`)
   - Plain-text fallback
6. Follow with one or two concise lines mentioning only the humans who have an action today. Never mention the Finance Agent directly; items requiring Finance Agent investigation are handled by the AP Agent via an authorized continuation card in the original thread.
7. If both lists are empty, skip the card and post one line: `No pending vendor payments today.`
