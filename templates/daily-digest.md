# Automation template: daily digest

**Trigger:** A daily schedule in the finance team's time zone, selected by the owner.

**Read:** Open payment items and unresolved discrepancies, including a source thread and current owner. Use a read-only identity.

**Output:** In the designated private finance room, report items waiting for a post check, reviewer, cardholder, receipt, discrepancy review or external confirmation. Group by next action and avoid account details or attachments. Use one digest per day. A digest never releases a payment or changes an approval.

**Offline check:** Run the demo and inspect `daily_digest.open_items`.
