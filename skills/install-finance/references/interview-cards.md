# Interview and approval cards

Ask every setup question with a Kylon card (`kylon workspace ui send`), never as a long numbered list in chat. Send one card per round, prefill (`defaultValue`) anything you already know from the conversation, and wait for submission before moving on.

Important card rules:
- Never add an `Other` option to `radio_group` or `checkbox_group`; Kylon cards include custom text input automatically.
- On button-only decision cards, set `description` only on the single `primary` recommended option (under 60 characters). Never set `description` on `secondary` buttons or on `field_group` submit buttons.
- Pass `--fallback-text "<plain summary>"`, `--blocks-file <blocks.json>`, and `--actions-file <actions.json>`. When replacing an open card, pass `--replaces <message_id>`.

## Round 1: Scope, paying entities, and brand

Blocks (`round1-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Let's set up Self-Driving Finance.** First, tell us which modules you need, how many legal entities pay vendors, and what brand name to show on external forms."
  },
  {
    "type": "field_group",
    "fields": [
      {
        "type": "radio_group",
        "fieldId": "scope",
        "label": "Which modules do you want to install?",
        "options": [
          {
            "label": "Vendor Payments + Creator Payments (recommended for marketing and AP teams)",
            "value": "vendor_and_creator",
            "description": "Both Apps, two-agent AP workflow, and all 3 Automations"
          },
          {
            "label": "Vendor Payments only",
            "value": "vendor_only",
            "description": "Vendor intake, AP ledger, approvals, and Airwallex sync + daily digest"
          }
        ]
      },
      {
        "type": "radio_group",
        "fieldId": "entities",
        "label": "How many paying legal entities do you use?",
        "options": [
          {
            "label": "One entity",
            "value": "single_entity"
          },
          {
            "label": "Two entities (for example US + International)",
            "value": "two_entities"
          }
        ]
      },
      {
        "type": "text",
        "fieldId": "brand_name",
        "label": "Brand name shown on external vendor and creator forms",
        "placeholder": "Acme Corp"
      },
      {
        "type": "text",
        "fieldId": "entity_labels",
        "label": "Paying entity display names (comma-separated)",
        "placeholder": "Acme US, Acme International"
      }
    ]
  }
]
```

Actions (`round1-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "submit_round_1",
    "label": "Save and continue",
    "style": "primary"
  }
]
```

## Round 2: Approvers, thresholds, and payment rails

Blocks (`round2-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Approvals, payment rails, and hard caps.** Tell us who approves payments, your dual-approval threshold, and which rails you use."
  },
  {
    "type": "field_group",
    "fields": [
      {
        "type": "text",
        "fieldId": "approvers",
        "label": "Designated human approvers (names or workspace user IDs)",
        "placeholder": "Alex Chen, Sam Patel"
      },
      {
        "type": "radio_group",
        "fieldId": "dual_threshold",
        "label": "Dual-approval threshold (two humans required at or above this amount)",
        "options": [
          {
            "label": "USD 1,000 (recommended default)",
            "value": "1000"
          },
          {
            "label": "USD 500",
            "value": "500"
          },
          {
            "label": "USD 5,000",
            "value": "5000"
          },
          {
            "label": "Every payment requires dual approval",
            "value": "0"
          }
        ]
      },
      {
        "type": "checkbox_group",
        "fieldId": "rails",
        "label": "Which payment rails will you use?",
        "options": [
          {
            "label": "Airwallex API (through restricted Finance Agent)",
            "value": "airwallex"
          },
          {
            "label": "Manual bank transfer / wire",
            "value": "manual_wire"
          },
          {
            "label": "Manual company card (Stripe / PayPal invoices)",
            "value": "company_card"
          }
        ]
      },
      {
        "type": "text",
        "fieldId": "planned_caps",
        "label": "Planned bank-side hard caps (per transfer and daily)",
        "placeholder": "USD 2,500 per transfer, USD 10,000 daily"
      }
    ]
  }
]
```

Actions (`round2-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "submit_round_2",
    "label": "Save and continue",
    "style": "primary"
  }
]
```

## Round 3: Rooms, agents, and Automations

Blocks (`round3-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Rooms, Agents, and Automation workflows.** Confirm where the workflows should run and which Automations to build now."
  },
  {
    "type": "field_group",
    "fields": [
      {
        "type": "text",
        "fieldId": "rooms",
        "label": "Target Room names (AP room, plus optional creator room)",
        "placeholder": "#vendor-payment, #creator-payments"
      },
      {
        "type": "text",
        "fieldId": "agents",
        "label": "Two separate Agent names (AP Agent with no bank keys, Finance Agent with restricted bank access)",
        "placeholder": "AP Agent, Finance Agent"
      },
      {
        "type": "checkbox_group",
        "fieldId": "automations",
        "label": "Which Automation workflows should we set up?",
        "options": [
          {
            "label": "Airwallex webhook receipt sync (reconciles transfer events and posts thread receipts)",
            "value": "airwallex_webhook"
          },
          {
            "label": "Daily pending payments digest (weekday morning blocker card)",
            "value": "daily_digest"
          },
          {
            "label": "Creator payments thread sync (one thread per creator handle)",
            "value": "creator_sync"
          }
        ]
      },
      {
        "type": "text",
        "fieldId": "digest_schedule",
        "label": "Preferred daily digest time and timezone",
        "placeholder": "09:00 weekdays America/Los_Angeles"
      }
    ]
  }
]
```

Actions (`round3-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "submit_round_3",
    "label": "Generate setup plan",
    "style": "primary"
  }
]
```

## Step 4: Design and security sign-off card

Fill the bracketed placeholders with the team's actual choices before sending.

Blocks (`design-approval-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Approve the Self-Driving Finance setup plan?**\n\n- **Scope and brand**: [modules], brand `[brand_name]`, entities `[entity_labels]`\n- **Approvals**: `[approvers]`, dual approval at `>= USD [threshold]`\n- **Two-agent separation**: `[AP Agent]` holds zero bank keys; `[Finance Agent]` is restricted to approvers only\n- **Apps**: Vendor Payments (private)[, Creator Payments (public forms, team-gated board)]\n- **Workflows**: [selected Automations], all rehearsed in `DRY_RUN=1` before enabling live writes\n- **Bank-side hard caps**: `[planned_caps]` (confirmed before connecting live banking)\n\nNothing is created or connected until you approve."
  }
]
```

Actions (`design-approval-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "approve_finance_design",
    "label": "Approve plan and start build",
    "style": "primary",
    "description": "Builds Rooms, Apps, Skills, and DRY_RUN workflows."
  },
  {
    "type": "button",
    "actionId": "revise_finance_design",
    "label": "Request changes",
    "style": "secondary"
  },
  {
    "type": "button",
    "actionId": "hold_finance_design",
    "label": "Hold for now",
    "style": "secondary"
  }
]
```

## Step 12a: Hard cap confirmation card

Send this card only after every Automation passed its `DRY_RUN` rehearsal and the synthetic smoke test ran against the banking sandbox (step 11). It verifies caps; it does not approve going live.

Blocks (`hard-cap-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Confirm bank-side hard payout caps (sandbox rehearsal passed)**\n\nPrompts and chat approval cards are never sufficient as the only financial limit. Before connecting `[banking_provider]` to `[Finance Agent]`, please confirm all three provider-side controls are active on your banking dashboard or API key:\n\n1. Hard per-transfer cap configured (`[per_transfer_cap]`)\n2. Hard daily payout cap configured (`[daily_cap]`)\n3. Bank-side approval enabled for transfers above your large-amount threshold\n\nCompany card payments (Stripe and PayPal invoices) stay manual on a capped corporate card. Until confirmed, the Finance Agent stays on the sandbox. Going live is a separate approval on the next card."
  }
]
```

Actions (`hard-cap-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "confirm_hard_caps_active",
    "label": "Confirmed: all three hard caps are active",
    "style": "primary",
    "description": "Records the cap values in the handoff note and sends the separate Go-Live Approval card. Nothing is connected yet."
  },
  {
    "type": "button",
    "actionId": "stay_sandbox_only",
    "label": "Not yet: stay on the sandbox",
    "style": "secondary",
    "description": "Nothing changes. The Finance Agent keeps only the sandbox connection."
  }
]
```

## Step 12b: Go-live approval card

Send this only after the Hard Cap card was confirmed. Only a finance owner may approve it.

Blocks (`go-live-blocks.json`):

```json
[
  {
    "type": "markdown",
    "content": "**Connect the live `[banking_provider]` account to `[Finance Agent]`?**\n\n- Sandbox rehearsal and synthetic smoke test: passed on `[date]`\n- Hard caps confirmed by `[finance_owner]`: per transfer `[per_transfer_cap]`, daily `[daily_cap]`, bank-side approval above `[threshold]`\n- After approval: the live account is connected to `[Finance Agent]` only, the webhook moves to the live account, and the sandbox connection is removed. The AP Agent keeps zero banking connections.\n\nNo live account is connected until you approve here."
  }
]
```

Actions (`go-live-actions.json`):

```json
[
  {
    "type": "button",
    "actionId": "approve_go_live",
    "label": "Approve: connect the live bank account",
    "style": "primary",
    "description": "The Agent connects the live account to the Finance Agent only and moves the webhook to it."
  },
  {
    "type": "button",
    "actionId": "hold_go_live",
    "label": "Hold: stay on the sandbox",
    "style": "secondary",
    "description": "Nothing is connected. The setup keeps running on the sandbox."
  }
]
```
