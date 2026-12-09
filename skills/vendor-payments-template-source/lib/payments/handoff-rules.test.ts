import test from "node:test";
import assert from "node:assert/strict";
import { FINANCE_AGENT_ID, autoHandoff, classifyResponse, handoffBody, handoffSummary, intakeUrl, resendable, type Handoff } from "./handoff-rules";

test("new requests are never sent to the Finance Agent intake automatically", () => {
 for (const status of ["requested", "needs_info", "awaiting_approval", "in_transit", "paid", "failed", "closed"] as const) {
  assert.equal(autoHandoff(status, "user_1"), false, status);
  assert.equal(autoHandoff(status, "agent_example"), false, status);
  assert.equal(autoHandoff(status, FINANCE_AGENT_ID), false, status);
 }
});

test("any unfinished request can be sent again", () => {
 for (const status of ["requested", "needs_info", "awaiting_approval", "in_transit", "failed"] as const) assert.equal(resendable(status), true, status);
 assert.equal(resendable("paid"), false);
 assert.equal(resendable("closed"), false);
});

test("the delivery carries ids only", () => {
 const body = handoffBody({ id: "dsp_0123456789abcdef", kind: "created", payment_id: "pay_2fbd6d9ee68946f6", ref_no: 38 }, "__VENDOR_PAYMENTS_APP_ID__", new Date("2026-10-12T23:00:00Z"));
 assert.deepEqual(body, { type: "payment_request.created", dispatch_id: "dsp_0123456789abcdef", payment_id: "pay_2fbd6d9ee68946f6", ref_no: 38, app_id: "__VENDOR_PAYMENTS_APP_ID__", sent_at: "2026-10-12T23:00:00.000Z" });
 assert.equal(handoffBody({ id: "dsp_0123456789abcdef", kind: "resent", payment_id: "pay_x", ref_no: 1 }, "a").type, "payment_request.resent");
});

test("only 2xx counts as sent; 4xx failed; anything else is unconfirmed", () => {
 assert.deepEqual(classifyResponse(200), { state: "sent", error: null });
 assert.deepEqual(classifyResponse(202), { state: "sent", error: null });
 assert.deepEqual(classifyResponse(404), { state: "failed", error: "rejected" });
 assert.deepEqual(classifyResponse(429), { state: "failed", error: "rejected" });
 assert.deepEqual(classifyResponse(500), { state: "uncertain", error: "server_error" });
 assert.deepEqual(classifyResponse(302), { state: "uncertain", error: "server_error" });
});

test("only an https intake address counts", () => {
 assert.equal(intakeUrl(undefined), null);
 assert.equal(intakeUrl("  "), null);
 assert.equal(intakeUrl("http://example.com/hook"), null);
 assert.equal(intakeUrl("not a url"), null);
 assert.equal(intakeUrl(" https://example.com/hook ")?.href, "https://example.com/hook");
});

test("the request page explains every outcome", () => {
 const h = (over: Partial<Handoff>): Handoff => ({ id: "dsp_0123456789abcdef", kind: "created", state: "sent", error: null, requested_by: "user_1", last_http_status: 202, created_at: "2026-10-12T23:00:00Z", attempted_at: null, delivered_at: null, ...over });
 assert.equal(handoffSummary(null).text, "Not sent to the Finance Agent yet.");
 assert.equal(handoffSummary(h({})).tone, "ok");
 assert.match(handoffSummary(h({ kind: "resent" })).text, /again/);
 assert.equal(handoffSummary(h({ state: "uncertain", error: "no_response" })).tone, "warn");
 assert.match(handoffSummary(h({ state: "failed", error: "not_configured" })).text, /not set up/);
 assert.match(handoffSummary(h({ state: "failed", error: "rejected", last_http_status: 404 })).text, /(404)/);
 assert.match(handoffSummary(h({ state: "suppressed" })).text, /Preview/);
});
