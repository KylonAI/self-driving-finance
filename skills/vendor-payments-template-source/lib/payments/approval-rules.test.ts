import { test } from "node:test";
import assert from "node:assert/strict";
import { environmentSettings, approvalsNeeded, approvalState, type ApprovalRecord, type ApprovalSettings } from "@/lib/payments/approval-rules";

const [APPROVER_1, APPROVER_2] = ["user_approver1", "user_approver2"];
const settings = (ids: string[] = [APPROVER_1, APPROVER_2], limit = 1000): ApprovalSettings => ({ configured: true, version: 1, two_approvals_from_usd: limit, approvers: Object.fromEntries(ids.map(id => [id, id])), ap_agent_id: null });
const rec = (over: Partial<ApprovalRecord>): ApprovalRecord => ({
 id: "apr_0000000000000000", approver_id: APPROVER_1, decision: "approve", reason: null, payee: "Northstar Studio", amount: "75.00", currency: "USD",
 paying_entity: "entity_intl", rail: "Airwallex", snapshot_sha: "a".repeat(64), created_at: "2026-10-23T00:00:00.000Z",
 handoff_state: null, handoff_message_id: null, handoff_thread_root_id: null, handoff_http_status: null, handoff_at: null, ...over,
});

test("under USD 1,000 needs one approval, 1,000 or more needs both", () => {
 assert.equal(approvalsNeeded("999.99", "USD", 1000), 1);
 assert.equal(approvalsNeeded("1000", "USD", 1000), 2);
 assert.equal(approvalsNeeded("725", "EUR", 1000), 1);
 assert.equal(approvalsNeeded("850", "EUR", 1000), 2);
 assert.equal(approvalsNeeded("50000", "INR", 1000), 1);
 assert.equal(approvalsNeeded("10", "XYZ", 1000), 2);
});

test("one approval completes a small payment; it must be for the current details", () => {
 const sha = "a".repeat(64);
 assert.equal(approvalState("75.00", "USD", sha, [rec({})], settings()).complete, true);
 assert.equal(approvalState("75.00", "USD", "b".repeat(64), [rec({})], settings()).complete, false);
});

test("a large payment needs both approvers; one of them is not enough", () => {
 const sha = "a".repeat(64);
 const one = approvalState("5000", "USD", sha, [rec({ amount: "5000" })], settings());
 assert.equal(one.complete, false);
 assert.deepEqual(one.waiting_for, [APPROVER_2]);
 const both = approvalState("5000", "USD", sha, [rec({ amount: "5000" }), rec({ approver_id: APPROVER_2, amount: "5000", created_at: "2026-10-23T00:01:00.000Z" })], settings());
 assert.equal(both.complete, true);
});

test("a rejection voids the approvals before it", () => {
 const sha = "a".repeat(64);
 const state = approvalState("5000", "USD", sha, [
  rec({ amount: "5000" }),
  rec({ approver_id: APPROVER_2, decision: "reject", reason: "wrong amount", amount: "5000", created_at: "2026-10-23T00:01:00.000Z" }),
  rec({ approver_id: APPROVER_2, amount: "5000", created_at: "2026-10-23T00:02:00.000Z" }),
 ], settings());
 assert.deepEqual(state.approved_by, [APPROVER_2]);
 assert.equal(state.complete, false);
});

test("dual approval completes with 2 of 4 configured approvers and fails closed with only 1 configured", () => {
 const sha = "a".repeat(64);
 const four = ["user_a1", "user_a2", "user_a3", "user_a4"];
 const twoOfFour = approvalState("5000", "USD", sha, [
  rec({ approver_id: "user_a1", amount: "5000" }),
  rec({ approver_id: "user_a3", amount: "5000", created_at: "2026-10-23T00:01:00.000Z" }),
 ], settings(four));
 assert.equal(twoOfFour.complete, true);
 const onlyOneConfigured = approvalState("5000", "USD", sha, [
  rec({ approver_id: "user_only1", amount: "5000" }),
 ], settings(["user_only1"]));
 assert.equal(onlyOneConfigured.complete, false);
});

test("the saved limit decides when a second approval is needed", () => {
 assert.equal(approvalsNeeded("4999.99", "USD", 5000), 1);
 assert.equal(approvalsNeeded("5000", "USD", 5000), 2);
 assert.equal(approvalsNeeded("0.01", "USD", 0), 2);
 const sha = "a".repeat(64);
 assert.equal(approvalState("600", "USD", sha, [rec({ amount: "600" })], settings(undefined, 1000)).complete, true);
 assert.equal(approvalState("600", "USD", sha, [rec({ amount: "600" })], settings(undefined, 500)).complete, false);
});

test("without settings nobody is an approver", () => {
 const none = environmentSettings({});
 assert.equal(none.configured, false);
 assert.equal(approvalState("1", "USD", "a".repeat(64), [rec({})], none).complete, false);
 assert.equal(environmentSettings({ PAYMENT_APPROVERS_JSON: "not json" }).configured, false);
 assert.deepEqual(environmentSettings({ PAYMENT_APPROVERS_JSON: '{"user_a":"Ana"}' }).approvers, { user_a: "Ana" });
});
