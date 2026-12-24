// Who may change the approval settings and what a valid change looks like. Pure functions.
import type { ApprovalSettings } from "@/lib/payments/approval-rules";

export type SettingsEditor = { actor: string; member: boolean; human: boolean; delegated: boolean };
export type Roster = { people: ReadonlyMap<string, string>; agents: ReadonlySet<string> };
export type SettingsChange = { two_approvals_from_usd: number; approvers: Record<string, string>; ap_agent_id: string | null };

// The first setup may come from the Room's Agent, right after a person answers the setup card.
// From then on only a current approver, signed in themselves, can change who approves or the limit:
// an Agent must never be able to loosen the rule that its own payments wait for. If every approver
// has left the Room, any person in the Room can name new ones.
export function settingsRefusal(editor: SettingsEditor, current: ApprovalSettings, roster: Roster): string | null {
 if (!editor.member) return "Restricted to vendor-payment Room members.";
 if (!current.configured) return null;
 if (!editor.human || editor.delegated) return "Approval settings are already set. Only an approver can change them, in the App itself.";
 const present = Object.keys(current.approvers).filter(id => roster.people.has(id));
 if (present.length && !present.includes(editor.actor)) return "Only a current approver can change the approval settings.";
 return null;
}

export function parseSettingsChange(input: Record<string, unknown>, current: ApprovalSettings, roster: Roster): SettingsChange | { error: string } {
 const unknown = Object.keys(input).filter(k => !["two_approvals_from_usd", "approver_ids", "ap_agent_id", "expected_version"].includes(k));
 if (unknown.length) return { error: `Unknown field: ${unknown.join(", ")}.` };
 const limit = input.two_approvals_from_usd;
 if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0 || limit > 1_000_000 || Math.abs(limit * 100 - Math.round(limit * 100)) > 1e-6) return { error: "two_approvals_from_usd must be a USD amount from 0 to 1,000,000." };
 const ids = input.approver_ids;
 if (!Array.isArray(ids) || ids.length < 1 || ids.length > 20 || new Set(ids).size !== ids.length) return { error: "approver_ids must list 1 to 20 different people." };
 const approvers: Record<string, string> = {};
 for (const id of ids) {
  const name = typeof id === "string" ? roster.people.get(id) : undefined;
  if (!name) return { error: "Every approver must be a person in the vendor-payment Room." };
  approvers[id as string] = name;
 }
 const agent = input.ap_agent_id === undefined ? current.ap_agent_id : input.ap_agent_id;
 if (agent !== null && (typeof agent !== "string" || !roster.agents.has(agent))) return { error: "ap_agent_id must be an Agent in the vendor-payment Room." };
 return { two_approvals_from_usd: limit, approvers, ap_agent_id: agent };
}
