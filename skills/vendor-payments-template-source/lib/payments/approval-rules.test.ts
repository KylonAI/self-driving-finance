import { test } from "node:test";
import assert from "node:assert/strict";
import { APPROVERS, approvalsNeeded, approvalState, type ApprovalRecord } from "@/lib/payments/approval-rules";

const [APPROVER_1, APPROVER_2] = Object.keys(APPROVERS);
const rec = (over: Partial<ApprovalRecord>): ApprovalRecord => ({
 id: "apr_0000000000000000", approver_id: APPROVER_1, decision: "approve", reason: null, payee: "Northstar Studio", amount: "75.00", currency: "USD",
 paying_entity: "entity_intl", rail: "Airwallex", snapshot_sha: "a".repeat(64), created_at: "2026-10-23T00:00:00.000Z",
 handoff_state: null, handoff_message_id: null, handoff_thread_root_id: null, handoff_http_status: null, handoff_at: null, ...over,
});

test("under USD 1,000 needs one approval, 1,000 or more needs both", () => {
 assert.equal(approvalsNeeded("999.99", "USD"), 1);
 assert.equal(approvalsNeeded("1000", "USD"), 2);
 assert.equal(approvalsNeeded("725", "EUR"), 1);
 assert.equal(approvalsNeeded("850", "EUR"), 2);
 assert.equal(approvalsNeeded("50000", "INR"), 1);
 assert.equal(approvalsNeeded("10", "XYZ"), 2);
});

test("one approval completes a small payment; it must be for the current details", () => {
 const sha = "a".repeat(64);
 assert.equal(approvalState("75.00", "USD", sha, [rec({})]).complete, true);
 assert.equal(approvalState("75.00", "USD", "b".repeat(64), [rec({})]).complete, false);
});

test("a large payment needs both approvers; one of them is not enough", () => {
 const sha = "a".repeat(64);
 const one = approvalState("5000", "USD", sha, [rec({ amount: "5000" })]);
 assert.equal(one.complete, false);
 assert.deepEqual(one.waiting_for, [APPROVER_2]);
 const both = approvalState("5000", "USD", sha, [rec({ amount: "5000" }), rec({ approver_id: APPROVER_2, amount: "5000", created_at: "2026-10-23T00:01:00.000Z" })]);
 assert.equal(both.complete, true);
});

test("a rejection voids the approvals before it", () => {
 const sha = "a".repeat(64);
 const state = approvalState("5000", "USD", sha, [
  rec({ amount: "5000" }),
  rec({ approver_id: APPROVER_2, decision: "reject", reason: "wrong amount", amount: "5000", created_at: "2026-10-23T00:01:00.000Z" }),
  rec({ approver_id: APPROVER_2, amount: "5000", created_at: "2026-10-23T00:02:00.000Z" }),
 ]);
 assert.deepEqual(state.approved_by, [APPROVER_2]);
 assert.equal(state.complete, false);
});

test("dual approval completes with 2 of 4 configured approvers and fails closed with only 1 configured", () => {
 const sha = "a".repeat(64);
 const four = ["user_a1", "user_a2", "user_a3", "user_a4"];
 const twoOfFour = approvalState("5000", "USD", sha, [
  rec({ approver_id: "user_a1", amount: "5000" }),
  rec({ approver_id: "user_a3", amount: "5000", created_at: "2026-10-23T00:01:00.000Z" }),
 ], four);
 assert.equal(twoOfFour.complete, true);
 const onlyOneConfigured = approvalState("5000", "USD", sha, [
  rec({ approver_id: "user_only1", amount: "5000" }),
 ], ["user_only1"]);
 assert.equal(onlyOneConfigured.complete, false);
});
