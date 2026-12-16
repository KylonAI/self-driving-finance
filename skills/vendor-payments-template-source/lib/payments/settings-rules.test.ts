import { test } from "node:test";
import assert from "node:assert/strict";
import { environmentSettings, type ApprovalSettings } from "@/lib/payments/approval-rules";
import { parseSettingsChange, settingsRefusal } from "@/lib/payments/settings-rules";

const roster = { people: new Map([["user_ana", "Ana"], ["user_ben", "Ben"]]), agents: new Set(["aaaaaaaaaaaa"]) };
const unset = environmentSettings({});
const set: ApprovalSettings = { configured: true, version: 3, two_approvals_from_usd: 1000, approvers: { user_ana: "Ana" }, ap_agent_id: "aaaaaaaaaaaa" };
const person = (actor: string, over = {}) => ({ actor, member: true, human: true, delegated: false, ...over });
const agent = { actor: "aaaaaaaaaaaa", member: true, human: false, delegated: false };

test("the Room's Agent can save the first settings, and never again", () => {
 assert.equal(settingsRefusal(agent, unset, roster), null);
 assert.match(settingsRefusal(agent, set, roster)!, /Only an approver/);
});
test("an Agent acting for an approver cannot change them either", () => {
 assert.match(settingsRefusal(person("user_ana", { delegated: true }), set, roster)!, /Only an approver/);
 assert.equal(settingsRefusal(person("user_ana"), set, roster), null);
});
test("other people cannot, unless every approver has left the Room", () => {
 assert.match(settingsRefusal(person("user_ben"), set, roster)!, /current approver/);
 assert.equal(settingsRefusal(person("user_ben"), { ...set, approvers: { user_gone: "Gone" } }, roster), null);
 assert.match(settingsRefusal(person("user_x", { member: false }), unset, roster)!, /Room members/);
});
test("a change names people and Agents from the Room and a sane limit", () => {
 const ok = { two_approvals_from_usd: 500, approver_ids: ["user_ana", "user_ben"], expected_version: 3 };
 assert.deepEqual(parseSettingsChange(ok, set, roster), { two_approvals_from_usd: 500, approvers: { user_ana: "Ana", user_ben: "Ben" }, ap_agent_id: "aaaaaaaaaaaa" });
 for (const bad of [{ approver_ids: [] }, { approver_ids: ["user_ana", "user_ana"] }, { approver_ids: ["user_stranger"] }, { approver_ids: ["aaaaaaaaaaaa"] },
  { two_approvals_from_usd: -1 }, { two_approvals_from_usd: "500" }, { two_approvals_from_usd: 1.001 }, { ap_agent_id: "bbbbbbbbbbbb" }, { surprise: 1 }]) {
  assert.ok("error" in parseSettingsChange({ ...ok, ...bad }, set, roster), JSON.stringify(bad));
 }
});
