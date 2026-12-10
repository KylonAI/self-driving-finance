import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBoardWritePayload,
  buildReceiptCard,
  extractBeneficiaryName,
  formatMoney,
  normalizeIsoTimestamp,
} from "../code/automations/airwallex-webhook-sync.ts";
import { buildDigestCard, classifyPayment, type PaymentRow } from "../code/automations/daily-pending-digest.ts";
import {
  buildCreatorThreadTitle,
  dryRunShape,
  formatSubmissionDetails,
  normHandle,
  safeText,
  safeUrlLink,
  validHandle,
} from "../code/automations/creator-payments-sync.ts";

test("Airwallex webhook builds board reconciliation payload with ticket, amount, and fee", () => {
  const event = {
    id: "evt_001",
    name: "payout.transfer.paid",
    account_id: "acct_demo",
    created_at: "2026-11-20T10:15:00+0000",
    data: {
      object: {
        id: "11111111-2222-4333-8444-555555555555",
        status: "PAID",
        source_amount: 1250.5,
        source_currency: "USD",
        fee_amount: 0,
        fee_currency: "USD",
        beneficiary: { company_name: "Northstar Studio LLC" },
        metadata: { payment_ticket_id: "pay_demo_001", origin_room_id: "room_ap", origin_thread_root_id: "th_001" },
      },
    },
  };
  const payload = buildBoardWritePayload(event);
  assert.deepEqual(payload, {
    transfer_id: "11111111-2222-4333-8444-555555555555",
    provider_status: "PAID",
    event_at: "2026-11-20T10:15:00.000Z",
    payment_ticket_id: "pay_demo_001",
    amount_sent: "1250.5",
    amount_sent_currency: "USD",
    fee: "0",
    fee_currency: "USD",
  });
  const card = buildReceiptCard(event);
  assert.ok(card);
  assert.match(card!.fallback, /Northstar Studio LLC/);
  assert.equal(card!.blocks.length, 3);
});

test("Airwallex webhook suppresses non-actionable funding SCHEDULED events", () => {
  const silent = buildReceiptCard({
    id: "evt_002",
    name: "payout.transfer.funding.scheduled",
    created_at: "2026-11-20T10:15:00Z",
    data: { object: { id: "tr_2", status: "SCHEDULED" } },
  });
  assert.equal(silent, null);

  const release = buildReceiptCard({
    id: "evt_003",
    name: "payout.transfer.scheduled",
    created_at: "2026-11-20T10:15:00Z",
    data: { object: { id: "tr_3", status: "SCHEDULED", source_amount: 500, source_currency: "USD", beneficiary: { first_name: "Alex", last_name: "Rivera" } } },
  });
  assert.ok(release);
  assert.match(release!.fallback, /Transfer released/);
});

test("Airwallex helpers format money, beneficiary names, and timezone offsets", () => {
  assert.equal(formatMoney(1200, "USD"), "USD 1,200.00");
  assert.equal(extractBeneficiaryName({ entity: { first_name: "Mina", last_name: "Chen" } }), "Mina Chen");
  assert.equal(normalizeIsoTimestamp("2026-11-20T18:30:00+0800"), "2026-11-20T10:30:00.000Z");
});

test("Daily digest classifies and sorts mismatches, card checkouts, approvals, and missing info", () => {
  const base: PaymentRow = {
    id: "p1", ref_no: 1, payee: "Northstar", amount: "450.00", currency: "USD",
    status: "awaiting_approval", rail: "Airwallex US ACH", next_step: "Approver 1",
    requested_on: "2026-11-18", thread_root_id: "th_1", discrepancy: null,
  };
  const cardPay: PaymentRow = { ...base, id: "p2", ref_no: 2, payee: "Harbor Labs", status: "approved", rail: "Stripe invoice (company card)" };
  const mismatch: PaymentRow = { ...base, id: "p3", ref_no: 3, payee: "Cedar Media", status: "paid", discrepancy: "Amount sent differs by USD 25" };

  assert.equal(classifyPayment(mismatch).bucket, "mismatch");
  assert.equal(classifyPayment(cardPay).bucket, "card_checkout");
  assert.equal(classifyPayment(base).bucket, "awaiting_approval");

  const digest = buildDigestCard([base, cardPay], [mismatch], "12/9");
  assert.equal(digest.total, 3);
  assert.equal(digest.counts.mismatch, 1);
  assert.equal(digest.counts.card_checkout, 1);
  assert.equal(digest.counts.awaiting_approval, 1);
  assert.ok(digest.fallback.indexOf("VP-003") < digest.fallback.indexOf("VP-002"));
  assert.ok(digest.fallback.indexOf("VP-002") < digest.fallback.indexOf("VP-001"));
});

test("Creator sync escapes untrusted markdown while keeping underscores inside URLs intact", () => {
  assert.equal(normHandle(" @demo_creator "), "demo_creator");
  assert.equal(validHandle("demo_creator"), true);
  assert.equal(validHandle("bad handle!"), false);
  assert.match(safeText("@everyone *bold*"), /@\u200beveryone \\\*bold\\\*/);
  assert.equal(
    safeUrlLink("https://x.com/demo_creator/status/123456"),
    "[x.com/demo_creator/status/123456](https://x.com/demo_creator/status/123456)",
  );

  const title = buildCreatorThreadTitle(
    "demo_creator",
    { record_id: "r1", data: { agreed_fee_usd: 400, payment_method: "paypal", status: "verified" } },
    1,
  );
  assert.equal(title, "@demo_creator (https://x.com/demo_creator) | $400 PayPal invoice, Verified | Post submitted, verify live");

  const body = formatSubmissionDetails({
    x_handle: "@demo_creator",
    full_name: "Demo Creator",
    agreed_fee_usd: 400,
    payment_method: "paypal",
    account_number: "000123456789",
    paypal_invoice_url: "https://www.paypal.com/invoice/p/#DEMO",
  });
  assert.match(body, /PayPal invoice/);
  assert.match(body, /\$400/);
  assert.match(body, /ending 6789/);
  assert.ok(!body.includes("000123456789"));
});

test("Creator sync dry-run log shape carries lengths only, never names, emails or payout fields", () => {
  const body = {
    content: "**Creator submission**\n- Full name: Jane Example\n- Email: jane@example.com\n- Account: ending 6789",
    title: "@janeexample · Jane Example",
    blocks: [{ type: "markdown", content: "Jane Example" }],
    mentions: { ids: ["user_demo"] },
    silent: false,
  };
  const shape = dryRunShape(body);
  const logged = JSON.stringify(shape);
  for (const secret of ["Jane", "jane@example.com", "6789", "janeexample", "user_demo"]) {
    assert.equal(logged.includes(secret), false, `dry-run log leaked ${secret}`);
  }
  assert.deepEqual(shape.content, { chars: body.content.length });
  assert.deepEqual(shape.blocks, { items: 1 });
  assert.deepEqual(shape.mentions, { keys: 1 });
  assert.equal(shape.silent, "boolean");
});
