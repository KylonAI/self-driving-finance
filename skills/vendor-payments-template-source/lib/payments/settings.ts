import "server-only";
import { queryRows } from "@/lib/db";
import { HttpError, type PaymentViewer } from "@/lib/vendor/auth";
import { environmentSettings, type ApprovalSettings } from "@/lib/payments/approval-rules";
import { parseSettingsChange, settingsRefusal } from "@/lib/payments/settings-rules";

// Read on every request that needs it: a change applies to the next decision, with no redeploy.
export async function approvalSettings(): Promise<ApprovalSettings> {
 const [row] = await queryRows(`SELECT version, two_approvals_from_usd::text AS two_approvals_from_usd, approvers, ap_agent_id FROM approval_settings WHERE id = 1`);
 if (!row) return environmentSettings();
 return { configured: true, version: Number(row.version), two_approvals_from_usd: Number(row.two_approvals_from_usd), approvers: row.approvers as Record<string, string>, ap_agent_id: (row.ap_agent_id as string | null) ?? null };
}

export async function saveApprovalSettings(viewer: PaymentViewer, actorLabel: string, input: Record<string, unknown>): Promise<ApprovalSettings> {
 const current = await approvalSettings();
 const roster = { people: viewer.people, agents: viewer.agents };
 const refusal = settingsRefusal(viewer, current, roster);
 if (refusal) throw new HttpError(403, refusal);
 if (input.expected_version !== current.version) throw new HttpError(409, "The approval settings changed since you read them. Read them again; nothing was saved.");
 const change = parseSettingsChange(input, current, roster);
 if ("error" in change) throw new HttpError(400, change.error);
 const approvers = JSON.stringify(change.approvers);
 const next = current.version + 1;
 // The version check is part of the write, so of two changes made at once only one is saved.
 const saved = await queryRows(`WITH saved AS (
   INSERT INTO approval_settings (id, version, two_approvals_from_usd, approvers, ap_agent_id, updated_by)
   VALUES (1, ?::int, ?::numeric, ?::jsonb, ?, ?)
   ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, two_approvals_from_usd = EXCLUDED.two_approvals_from_usd, approvers = EXCLUDED.approvers,
    ap_agent_id = EXCLUDED.ap_agent_id, updated_by = EXCLUDED.updated_by, updated_at = now()
   WHERE approval_settings.version = EXCLUDED.version - 1 RETURNING *)
  INSERT INTO approval_settings_history (version, two_approvals_from_usd, approvers, ap_agent_id, updated_by)
  SELECT version, two_approvals_from_usd, approvers, ap_agent_id, updated_by FROM saved RETURNING version`,
  [next, change.two_approvals_from_usd, approvers, change.ap_agent_id, actorLabel]).catch((error: { code?: string }) => {
   if (error?.code === "23505") return [];
   throw error;
  });
 if (!saved.length) throw new HttpError(409, "Someone else changed the approval settings at the same time. Read them again; nothing was saved.");
 return approvalSettings();
}
