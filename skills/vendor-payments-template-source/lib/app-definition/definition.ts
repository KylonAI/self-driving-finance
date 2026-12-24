import type { AppDefinition } from "@/lib/app-definition/types";
export const appDefinition: AppDefinition = {
  "dataViewer": {
    "mode": "disabled"
  },
  "app": {
    "id": "replace_with_real_kylon_app_id",
    "name": "Vendor Payments",
    "description": "Vendor Payments, visible to this workspace only. Anyone in the workspace can file a payment request, attach its invoice and follow their own requests; a request filed from outside the vendor-payment Room posts a note into that Room. vendor-payment Room members see and work every request, the vendor submission inbox and the vendor form. AP Agent checks requests and asks designated approvers to approve, on a card in the payment's thread or here in the Awaiting approval view (one of them below the team's limit, two from the limit up; USD 1,000 unless changed in Settings). An approval made here is recorded with the exact details approved and posted in the payment's thread as the approver's own message, which wakes the AP Agent to hand it to the Finance Agent. The App never sends money; The Finance Agent pays approved Airwallex payments and Airwallex receipts update the list. The Dashboard page sums up the same requests: paid by month, waiting for approval, top payees and possible duplicates. New live vendor submissions notify the designated AP reviewer with name and private link only.",
    "version": "2.7.0",
    "baseUrl": "https://replace-with-real-kylon-app-url.invalid",
    "delegation": "live_human_turn"
  },
  "entities": [],
  "openapi": {
    "paths": {
      "/api/submissions": {
        "post": {
          "summary": "Submit Vendor payment information",
          "description": "Write-only intake. Multipart fields and optional invoice (PDF/PNG/JPEG; max 3 MiB). Requires consent=yes and a UUIDv4 submission_id. Identical retries are idempotent; changed retries return 409. No bank data is returned. Creates pending_verification, never executes a payment. Rate limited by contact email. Required for all: legal_name, vendor_type, contact_email, country, currency, payment_method, consent and submission_id. contact_name and payee_address are optional. Bank name and bank address are optional for every method. ACH requires account_holder, account_number, routing_number and account_type; bank_country is optional. Wire requires account_holder, bank_country, account_number and swift; wire_routing and intermediary are optional. IBAN requires account_holder and iban; bank_country and swift are optional. PayPal requires paypal_email. Optional fields may be omitted or blank; provided routing, IBAN, SWIFT and email values still undergo format validation. This exception list is exhaustive; all other requirements remain unchanged. Some omitted details may be requested before payment if the provider requires them. A newly inserted live submission atomically schedules one Room reminder mentioning the designated AP reviewer; only vendor name and private record link are posted, with no banking data, amount or attachment. Preview submissions suppress reminders. Existing records are not backfilled; identical retries never repost. Reminder failure does not change the successful intake receipt. Ambiguous delivery is held for reconciliation rather than blindly retried.",
          "responses": {
            "201": {
              "description": "Received; no private details are returned.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "200": {
              "description": "Identical retry received.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid fields or file.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Submission ID already used for different data.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "413": {
              "description": "Invoice too large.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "429": {
              "description": "Submission limit exceeded.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "requestBody": {
            "required": true,
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "required": [
                    "submission_id",
                    "legal_name",
                    "vendor_type",
                    "contact_email",
                    "country",
                    "currency",
                    "payment_method",
                    "consent"
                  ],
                  "properties": {
                    "submission_id": {
                      "type": "string"
                    },
                    "legal_name": {
                      "type": "string"
                    },
                    "vendor_type": {
                      "type": "string"
                    },
                    "contact_name": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "contact_email": {
                      "type": "string"
                    },
                    "payee_address": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "country": {
                      "type": "string"
                    },
                    "currency": {
                      "type": "string"
                    },
                    "payment_method": {
                      "type": "string"
                    },
                    "consent": {
                      "type": "string"
                    },
                    "service_description": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "amount": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "invoice_number": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "website": {
                      "type": "string"
                    },
                    "account_holder": {
                      "type": "string"
                    },
                    "bank_name": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "bank_country": {
                      "type": "string",
                      "description": "Required for wire; optional for ACH and IBAN."
                    },
                    "account_number": {
                      "type": "string"
                    },
                    "routing_number": {
                      "type": "string"
                    },
                    "account_type": {
                      "type": "string"
                    },
                    "bank_address": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "swift": {
                      "type": "string",
                      "description": "Required for wire; optional for IBAN."
                    },
                    "wire_routing": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "intermediary": {
                      "type": "string",
                      "description": "Optional; may be omitted."
                    },
                    "iban": {
                      "type": "string"
                    },
                    "paypal_email": {
                      "type": "string"
                    },
                    "invoice": {
                      "type": "string",
                      "format": "binary",
                      "description": "Optional; may be omitted."
                    }
                  }
                }
              }
            }
          }
        }
      },
      "/api/inbox": {
        "get": {
          "summary": "List Vendor submissions",
          "description": "Private; verifies the trusted request actor is a current vendor-payment Room member. Returns metadata, not banking details; max 25 records ordered newest first. Pagination cursor is next_cursor. No writes.",
          "responses": {
            "200": {
              "description": "Successful request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Authentication required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "parameters": [
            {
              "in": "query",
              "name": "status",
              "schema": {
                "type": "string",
                "enum": [
                  "pending_verification",
                  "verified",
                  "needs_information"
                ]
              },
              "description": "Optional status filter."
            },
            {
              "in": "query",
              "name": "cursor",
              "schema": {
                "type": "string"
              },
              "description": "Previous next_cursor."
            }
          ]
        }
      },
      "/api/inbox/{id}": {
        "get": {
          "summary": "Read one Vendor submission",
          "description": "Private Room-member access only. Returns bank details; never display outside the owning Room audience. No writes.",
          "responses": {
            "200": {
              "description": "Successful request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Authentication required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "parameters": [
            {
              "in": "path",
              "name": "id",
              "required": true,
              "schema": {
                "type": "string"
              },
              "description": "Submission UUID."
            }
          ]
        },
        "patch": {
          "summary": "Change verification status",
          "description": "Private Room-member access only. Only status may change; records reviewer and updated timestamp. Verified means payment details reviewed, not paid or payment approved. Repeating the same status keeps state but updates review attribution.",
          "responses": {
            "200": {
              "description": "Successful request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Authentication required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "parameters": [
            {
              "in": "path",
              "name": "id",
              "required": true,
              "schema": {
                "type": "string"
              },
              "description": "Submission UUID."
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "status"
                  ],
                  "properties": {
                    "status": {
                      "type": "string",
                      "enum": [
                        "pending_verification",
                        "verified",
                        "needs_information"
                      ]
                    }
                  }
                }
              }
            }
          }
        }
      },
      "/api/inbox/{id}/invoice": {
        "get": {
          "summary": "Download invoice",
          "description": "Private Room-member access only. Returns attachment bytes from the App database. No public file URLs; no writes.",
          "responses": {
            "200": {
              "description": "Protected invoice attachment.",
              "content": {
                "application/octet-stream": {
                  "schema": {
                    "type": "string",
                    "format": "binary"
                  }
                }
              }
            },
            "401": {
              "description": "Sign-in required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Invoice not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "parameters": [
            {
              "in": "path",
              "name": "id",
              "required": true,
              "schema": {
                "type": "string"
              },
              "description": "Submission UUID."
            }
          ]
        }
      },
      "/api/inbox/{id}/reminder": {
        "get": {
          "summary": "Read submission reminder state",
          "description": "Private Room-member access only. Read-only. not_scheduled means an existing pre-reminder record; no backfill. sending or uncertain requires delivery reconciliation and cannot be retried automatically. No banking data or payloads returned.",
          "parameters": [
            {
              "in": "path",
              "name": "id",
              "required": true,
              "schema": {
                "type": "string",
                "format": "uuid"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "Reminder state only.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid submission.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign-in required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Submission not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Not eligible for retry.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or access verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "post": {
          "summary": "Retry a definitely failed submission reminder",
          "description": "Room members only; real Room message mentioning the designated AP reviewer if delivery succeeds. Explicit operator action for state=failed only. Atomic claim prevents concurrent duplicates. sent, sending, uncertain, suppressed and not_scheduled cannot replay. Recipient/destination/content are server-owned; no input fields. Preview never sends. Does not change payment verification or initiate payment.",
          "parameters": [
            {
              "in": "path",
              "name": "id",
              "required": true,
              "schema": {
                "type": "string",
                "format": "uuid"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "Reminder state only.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid submission.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign-in required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Submission not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Not eligible for retry.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or access verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments": {
        "get": {
          "summary": "List payment requests",
          "description": "vendor-payment Room members see every request; anyone else in the workspace (people, or Agents acting for a person in a live turn) sees only the requests they filed, with counts and totals over those, without the Room-only finance details, and cannot use the mismatch view. Returns up to 50 requests per page, open ones first, then paid, then closed; newest first within each group. Includes counts per view (all, open, paid, closed, mismatch) and paid/open totals per currency. Never returns bank details. Filters: view (all|open|paid|closed|mismatch = has a reconciliation discrepancy), q (payee, purpose, invoice, provider reference, requester), submission (vendor submission id), transfer (exact Airwallex transfer id, for webhook/reconciliation lookups). Pagination: pass next_cursor as cursor. No writes. view=approval lists requests in awaiting_approval (Room members only). For Room members, rows in awaiting_approval or approved carry approval = {needed (1 under USD 1,000, 2 otherwise), approved_by, waiting_for, complete, rejected, handoff, records}. Filters who, category and entity narrow the rows, counts and totals together. The response also has usd_totals (paid and still open as one approximate USD figure, other currencies at ECB daily rates) and, for Room members, facets.requesters (everyone who has filed requests, with counts, for the Requested by filter).",
          "parameters": [
            {
              "in": "query",
              "name": "view",
              "schema": {
                "type": "string",
                "enum": [
                  "all",
                  "approval",
                  "open",
                  "paid",
                  "closed",
                  "mismatch"
                ]
              }
            },
            {
              "in": "query",
              "name": "q",
              "schema": {
                "type": "string",
                "maxLength": 100
              }
            },
            {
              "in": "query",
              "name": "submission",
              "schema": {
                "type": "string",
                "format": "uuid"
              }
            },
            {
              "in": "query",
              "name": "cursor",
              "schema": {
                "type": "string"
              }
            },
            {
              "in": "query",
              "name": "transfer",
              "schema": {
                "type": "string",
                "format": "uuid"
              },
              "description": "Exact Airwallex transfer id; returns the linked request, if any."
            },
            {
              "in": "query",
              "name": "who",
              "schema": {
                "type": "string"
              },
              "description": "Requester filter: a member id (user_…), or none for requests without one."
            },
            {
              "in": "query",
              "name": "category",
              "schema": {
                "type": "string",
                "enum": [
                  "creator",
                  "agency",
                  "event",
                  "software",
                  "professional_services",
                  "ads",
                  "other"
                ]
              }
            },
            {
              "in": "query",
              "name": "entity",
              "schema": {
                "type": "string",
                "enum": [
                  "entity_us",
                  "entity_intl",
                  "none"
                ]
              },
              "description": "Paying company filter; none = not set."
            }
          ],
          "responses": {
            "200": {
              "description": "payments, counts, totals, next_cursor.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "post": {
          "summary": "Create a payment request",
          "description": "Anyone in the workspace: people, Agents in the vendor-payment Room, or Agents acting for a person in a live turn. Records a request; it does not approve or send money. Outside the Room the requester is always the caller and only payee, purpose, category, amount, currency, due_on, issued_on, invoice_number, invoice_file_id, thread_root_id, next_step and paying_entity are accepted; such a request also posts one note into the vendor-payment Room (production only). Defaults: status requested, currency USD, category other, requested_on today (Pacific), requester = the signed-in human unless requester_id is given (Room members only). Moving to in_transit or paid without a date stamps today's Pacific date. Writes the request plus a 'created' history entry in one statement. New requests are not sent to the Finance Agent automatically: to get one approved and paid, ask AP Agent in the payment's own thread, who posts an approval card for designated approvers. Not idempotent: check the list first to avoid duplicates. Attach the invoice afterwards with POST /api/payments/{paymentId}/invoice. Returns record_id.",
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": [
                    "payee"
                  ],
                  "properties": {
                    "payee": {
                      "type": "string",
                      "maxLength": 300,
                      "description": "Legal name of who gets paid."
                    },
                    "purpose": {
                      "type": "string",
                      "maxLength": 1000
                    },
                    "category": {
                      "type": "string",
                      "enum": [
                        "creator",
                        "agency",
                        "event",
                        "software",
                        "professional_services",
                        "ads",
                        "other"
                      ]
                    },
                    "amount": {
                      "type": "string",
                      "description": "Positive decimal with up to two places, in currency. May be null when unknown."
                    },
                    "currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "status": {
                      "type": "string",
                      "enum": [
                        "requested",
                        "needs_info",
                        "awaiting_approval",
                        "approved",
                        "in_transit",
                        "paid",
                        "failed",
                        "closed"
                      ],
                      "description": "requested=raised; needs_info=blocked on details; awaiting_approval=checked by the AP Agent, waiting for designated approvers; approved=all required approvals in, waiting for the Finance Agent to send; in_transit=released, not confirmed paid; paid=paid per provider or card receipt; failed=rejected or returned; closed=no payment (cancelled, not needed, resolved another way)."
                    },
                    "next_step": {
                      "type": "string",
                      "maxLength": 2000,
                      "description": "What the request is waiting on. Never include bank account numbers."
                    },
                    "requester_id": {
                      "type": "string",
                      "description": "Workspace user id (user_...). Defaults to the signed-in human; agents should pass the human who asked."
                    },
                    "requester_name": {
                      "type": "string",
                      "maxLength": 200
                    },
                    "requested_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "due_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "paying_entity": {
                      "type": "string",
                      "enum": [
                        "entity_us",
                        "entity_intl"
                      ],
                      "description": "entity_us = US Entity; entity_intl = International Entity"
                    },
                    "rail": {
                      "type": "string",
                      "maxLength": 160,
                      "description": "How it is paid, e.g. 'Airwallex US · ACH'."
                    },
                    "provider_ref": {
                      "type": "string",
                      "maxLength": 160,
                      "description": "Provider short reference or transfer id prefix. Not a bank account."
                    },
                    "invoice_number": {
                      "type": "string",
                      "maxLength": 160
                    },
                    "invoice_file_id": {
                      "type": "string",
                      "description": "Kylon file id or file link of the invoice in the vendor-payment Room."
                    },
                    "payment_note": {
                      "type": "string",
                      "maxLength": 2000
                    },
                    "sent_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "paid_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "thread_root_id": {
                      "type": "string",
                      "description": "vendor-payment thread root id or thread link."
                    },
                    "submission_id": {
                      "type": "string",
                      "format": "uuid",
                      "description": "Linked vendor submission (public form record)."
                    },
                    "note": {
                      "type": "string",
                      "maxLength": 1000,
                      "description": "Optional note stored in the request history only."
                    },
                    "airwallex_transfer_id": {
                      "type": "string",
                      "format": "uuid",
                      "description": "Full Airwallex transfer id (either tenant). One transfer links to one request. A request already linked to a different transfer returns 409; clear it (null) first if the link really changed."
                    },
                    "amount_sent": {
                      "type": "string",
                      "description": "Provider transfer_amount the payee receives. Must come with amount_sent_currency; null clears both."
                    },
                    "amount_sent_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "fee": {
                      "type": "string",
                      "description": "Provider fee, zero allowed. Must come with fee_currency; null clears both."
                    },
                    "fee_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "settled_at": {
                      "type": "string",
                      "format": "date-time",
                      "description": "When payment was confirmed as arrived, ISO with time zone. Requires settled_basis. With status paid and no paid_on, paid_on becomes its Pacific date."
                    },
                    "discrepancy": {
                      "type": "string",
                      "maxLength": 2000,
                      "description": "Reconciliation mismatch in plain words (amount, currency or payee differs from the request). null clears it once resolved. Never include bank account numbers."
                    },
                    "reconciled_at": {
                      "type": "string",
                      "format": "date-time",
                      "description": "When the record was last checked against Airwallex, whether or not it matched."
                    },
                    "settled_basis": {
                      "type": "string",
                      "maxLength": 200,
                      "description": "Evidence for settled_at, e.g. 'Airwallex settlement event' or 'Payee confirmed receipt by email'. settled_at and settled_basis are set or cleared together. Airwallex PAID alone is not settlement."
                    },
                    "issued_on": {
                      "type": "string",
                      "format": "date",
                      "description": "Invoice date."
                    },
                    "requested_via": {
                      "type": "string",
                      "description": "Room members only: the Agent (or member) that relayed this request for the requester, shown as \"via @APAgent\". Set requester_id to the person who asked."
                    }
                  }
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": "Created; returns record_id, payment and history.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}": {
        "get": {
          "summary": "Read one payment request",
          "description": "vendor-payment Room members can read any request; anyone else only the requests they filed (404 otherwise), without the Room-only finance details (Airwallex ids, amount sent, fees, settlement, mismatch and payment notes, thread and vendor submission links) and without the team's history notes. Returns the request (no bank details), the linked vendor submission name, and its history (newest first) with actor names when the viewer is a signed-in human. Room members also get handoff: the latest send to the Finance Agent (kind created|resent, state pending|sending|sent|failed|uncertain|suppressed, error not_configured|rejected|server_error|no_response, times; never the intake address), or null. No writes. Room members also get approval: the approval state with every recorded approval or rejection (approver, decision, reason, the exact payee/amount/currency/paying_entity/rail approved, time) and, for the approval that completed the request or a rejection, the thread message it was posted as (handoff_state sent|failed|suppressed, handoff_message_id, handoff_thread_root_id). The Finance Agent checks this record before paying an approval made in the App.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "payment and events.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "patch": {
          "summary": "Update a payment request",
          "description": "Room members only (humans, or Agents in the Room). Send only the fields to change; null clears an optional field. Changing status writes a 'status' history entry (from -> to); other edits write an 'updated' entry; optional note goes to history. Marking paid without paid_on records today's Pacific date (or settled_at's Pacific date when given); marking in_transit without sent_on records today. Guards: a request linked to one Airwallex transfer refuses a different transfer id (409); settled_at needs settled_basis; provider amounts need their currency. For Airwallex webhook and reconciliation updates use POST /api/payments/airwallex-events instead, which also ignores repeated and out-of-order events. Updating a record never approves or sends a payment. Outside the vendor-payment Room: only the requester, only the requester fields listed on create, and only while the request is requested or needs_info (409 otherwise). Changing payee, amount, currency, paying_entity or rail while the request is approved voids the approval: the request goes back to awaiting_approval and needs approving again. Agents may set awaiting_approval when they ask for approval, and approved after a card approval.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "payee": {
                      "type": "string",
                      "maxLength": 300,
                      "description": "Legal name of who gets paid."
                    },
                    "purpose": {
                      "type": "string",
                      "maxLength": 1000
                    },
                    "category": {
                      "type": "string",
                      "enum": [
                        "creator",
                        "agency",
                        "event",
                        "software",
                        "professional_services",
                        "ads",
                        "other"
                      ]
                    },
                    "amount": {
                      "type": "string",
                      "description": "Positive decimal with up to two places, in currency. May be null when unknown."
                    },
                    "currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "status": {
                      "type": "string",
                      "enum": [
                        "requested",
                        "needs_info",
                        "awaiting_approval",
                        "approved",
                        "in_transit",
                        "paid",
                        "failed",
                        "closed"
                      ],
                      "description": "requested=raised; needs_info=blocked on details; awaiting_approval=checked by the AP Agent, waiting for designated approvers; approved=all required approvals in, waiting for the Finance Agent to send; in_transit=released, not confirmed paid; paid=paid per provider or card receipt; failed=rejected or returned; closed=no payment (cancelled, not needed, resolved another way)."
                    },
                    "next_step": {
                      "type": "string",
                      "maxLength": 2000,
                      "description": "What the request is waiting on. Never include bank account numbers."
                    },
                    "requester_id": {
                      "type": "string",
                      "description": "Workspace user id (user_...). Defaults to the signed-in human; agents should pass the human who asked."
                    },
                    "requester_name": {
                      "type": "string",
                      "maxLength": 200
                    },
                    "requested_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "due_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "paying_entity": {
                      "type": "string",
                      "enum": [
                        "entity_us",
                        "entity_intl"
                      ],
                      "description": "entity_us = US Entity; entity_intl = International Entity"
                    },
                    "rail": {
                      "type": "string",
                      "maxLength": 160,
                      "description": "How it is paid, e.g. 'Airwallex US · ACH'."
                    },
                    "provider_ref": {
                      "type": "string",
                      "maxLength": 160,
                      "description": "Provider short reference or transfer id prefix. Not a bank account."
                    },
                    "invoice_number": {
                      "type": "string",
                      "maxLength": 160
                    },
                    "invoice_file_id": {
                      "type": "string",
                      "description": "Kylon file id or file link of the invoice in the vendor-payment Room."
                    },
                    "payment_note": {
                      "type": "string",
                      "maxLength": 2000
                    },
                    "sent_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "paid_on": {
                      "type": "string",
                      "format": "date"
                    },
                    "thread_root_id": {
                      "type": "string",
                      "description": "vendor-payment thread root id or thread link."
                    },
                    "submission_id": {
                      "type": "string",
                      "format": "uuid",
                      "description": "Linked vendor submission (public form record)."
                    },
                    "note": {
                      "type": "string",
                      "maxLength": 1000,
                      "description": "Optional note stored in the request history only."
                    },
                    "airwallex_transfer_id": {
                      "type": "string",
                      "format": "uuid",
                      "description": "Full Airwallex transfer id (either tenant). One transfer links to one request. A request already linked to a different transfer returns 409; clear it (null) first if the link really changed."
                    },
                    "amount_sent": {
                      "type": "string",
                      "description": "Provider transfer_amount the payee receives. Must come with amount_sent_currency; null clears both."
                    },
                    "amount_sent_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "fee": {
                      "type": "string",
                      "description": "Provider fee, zero allowed. Must come with fee_currency; null clears both."
                    },
                    "fee_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "settled_at": {
                      "type": "string",
                      "format": "date-time",
                      "description": "When payment was confirmed as arrived, ISO with time zone. Requires settled_basis. With status paid and no paid_on, paid_on becomes its Pacific date."
                    },
                    "discrepancy": {
                      "type": "string",
                      "maxLength": 2000,
                      "description": "Reconciliation mismatch in plain words (amount, currency or payee differs from the request). null clears it once resolved. Never include bank account numbers."
                    },
                    "reconciled_at": {
                      "type": "string",
                      "format": "date-time",
                      "description": "When the record was last checked against Airwallex, whether or not it matched."
                    },
                    "settled_basis": {
                      "type": "string",
                      "maxLength": 200,
                      "description": "Evidence for settled_at, e.g. 'Airwallex settlement event' or 'Payee confirmed receipt by email'. settled_at and settled_basis are set or cleared together. Airwallex PAID alone is not settlement."
                    },
                    "issued_on": {
                      "type": "string",
                      "format": "date",
                      "description": "Invoice date."
                    },
                    "requested_via": {
                      "type": "string",
                      "description": "The Agent (or member) that relayed this request for the requester."
                    }
                  }
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "Updated payment and history.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/airwallex-events": {
        "post": {
          "summary": "Apply an Airwallex transfer event to its payment request",
          "description": "Room members only; meant for the Finance Agent's Airwallex webhook and daily reconciliation. Writes the record only: it never creates, retries or cancels a transfer. Target: payment_ticket_id from transfer metadata (ticket_id is accepted as the older name; if both are present and differ, 409 and nothing is written), otherwise the request already linked to transfer_id. 409 if transfer_id is linked to a different request than the ticket, or the ticket is linked to a different transfer; 404 if nothing matches. Ordering: event_at is the provider's event time. The event applies only if it is newer than the last applied event for that request; repeats and late arrivals return 200 with applied=false, reason=stale, and change nothing. Status: explicit status wins; otherwise provider_status maps IN_APPROVAL->awaiting_approval, SCHEDULED/PROCESSING/SENT->in_transit, PAID->paid, FAILED/RETURNED/REVERSED/REJECTED->failed; other words (e.g. CANCELLED) are recorded without moving the request. Ordering is by event time only, so a failure, return or reversal that happens after PAID updates the request; only older or repeated events are ignored. PAID is not settlement: settled_at needs settled_basis (evidence). Paid/sent dates default to the event's Pacific date. Each applied event adds a 'provider' history entry.",
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": [
                    "transfer_id",
                    "event_at"
                  ],
                  "properties": {
                    "transfer_id": {
                      "type": "string",
                      "format": "uuid",
                      "description": "Airwallex transfer id."
                    },
                    "payment_ticket_id": {
                      "type": "string",
                      "description": "Payment request id (pay_…) from transfer metadata.payment_ticket_id."
                    },
                    "ticket_id": {
                      "type": "string",
                      "description": "Older metadata name for the same id; must agree with payment_ticket_id when both are sent."
                    },
                    "event_at": {
                      "type": "string",
                      "format": "date-time",
                      "description": "Provider event time, ISO with time zone; used for ordering and de-duplication."
                    },
                    "provider_status": {
                      "type": "string",
                      "description": "Airwallex status word, e.g. SENT, PAID, FAILED."
                    },
                    "status": {
                      "type": "string",
                      "enum": [
                        "requested",
                        "needs_info",
                        "awaiting_approval",
                        "approved",
                        "in_transit",
                        "paid",
                        "failed",
                        "closed"
                      ],
                      "description": "Optional override of the default mapping."
                    },
                    "amount_sent": {
                      "type": "string"
                    },
                    "amount_sent_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "fee": {
                      "type": "string"
                    },
                    "fee_currency": {
                      "type": "string",
                      "pattern": "^[A-Z]{3}$"
                    },
                    "settled_at": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "settled_basis": {
                      "type": "string",
                      "maxLength": 200,
                      "description": "Evidence for settled_at, e.g. 'Airwallex settlement event' or 'Payee confirmed receipt by email'. settled_at and settled_basis are set or cleared together. Airwallex PAID alone is not settlement."
                    },
                    "note": {
                      "type": "string",
                      "maxLength": 1000,
                      "description": "Optional note added to the history entry."
                    }
                  }
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "record_id, applied (false with reason=stale when ignored), payment.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "No matching payment request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Conflicting ticket ids or transfer links; nothing written.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/dashboard": {
        "get": {
          "summary": "Finance dashboard",
          "description": "vendor-payment Room members only. Everything is read from the payment requests; there is no second copy. Returns months (the last 6 months, USD paid in each), waiting (how many requests await approval, their USD total and the 10 waiting longest), top_payees (the 5 paid most in the last 12 months), duplicates (pairs of requests with the same payee and invoice number, or the same payee and amount within 45 days when either has no invoice number; state is to_check, stopped = one of the two was closed without a payment, or paid_twice), stopped (how many were stopped), unconverted currencies left out of the USD figures, and rate_date and rate_source of the rates used. No writes.",
          "responses": {
            "200": {
              "description": "months, waiting, top_payees, duplicates and totals.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Restricted to vendor-payment Room members.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/settings/approval": {
        "get": {
          "summary": "Approval settings",
          "description": "vendor-payment Room members only. Returns settings {configured, version, two_approvals_from_usd, approvers {user id: name}, ap_agent_id}, can_edit for this caller, and people (the Room's people, who can be approvers). configured=false means nobody can approve yet. No writes.",
          "responses": {
            "200": {
              "description": "settings, can_edit and people.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Restricted to vendor-payment Room members.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "put": {
          "summary": "Save the approval settings",
          "description": "Replaces who approves payments and the amount from which two approvals are needed. While configured=false the Room's Agent may save the first settings, exactly as a person answered them. After that only a current approver, signed in themselves, can change them; Agents, including an Agent acting for an approver, get 403 and should link the approver to /settings. Applies to every request still waiting for approval. Every version is kept.",
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": [
                    "expected_version",
                    "two_approvals_from_usd",
                    "approver_ids"
                  ],
                  "properties": {
                    "expected_version": {
                      "type": "integer",
                      "minimum": 0,
                      "description": "settings.version from GET; 409 when it moved on."
                    },
                    "two_approvals_from_usd": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1000000,
                      "description": "Payments of this USD value or more need two approvers; below it, one. 0 means always two."
                    },
                    "approver_ids": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 20,
                      "uniqueItems": true,
                      "items": {
                        "type": "string"
                      },
                      "description": "Workspace user ids of people in the vendor-payment Room."
                    },
                    "ap_agent_id": {
                      "type": [
                        "string",
                        "null"
                      ],
                      "description": "The Room Agent that receives approvals; keep the current one by leaving it out."
                    }
                  },
                  "additionalProperties": false
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "The saved settings, like GET.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Not allowed to change the settings.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "The settings changed since they were read; nothing was saved.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/me": {
        "get": {
          "summary": "Who is calling",
          "description": "Any signed-in workspace member. Returns viewer {actor, name, human, delegated, room_member, approver}; approver is true for designated approvers signed in themselves. room_member=true sees and works every request; otherwise only their own. delegated=true means an Agent is acting for the person. No writes.",
          "responses": {
            "200": {
              "description": "viewer.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Not allowed for this caller, or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}/finance-handoff": {
        "post": {
          "summary": "Send a payment request to the Finance Agent",
          "description": "vendor-payment Room members only (people, or Agents in the Room). Hands the request to the Finance Agent, through the Finance Agent's own intake Automation so the Finance Agent picks it up and prepares the payment: use it for requests filed before automatic handoff existed, or when an earlier send failed or is unconfirmed (check the history for the Finance Agent's pickup first). Sends only ids (dispatch_id, payment_id, ref_no); The Finance Agent reads the request from this App. No request body. Refused with 409 for paid or closed requests, and while another send for the same request is in progress or was accepted in the last minute; nothing is sent then. 503 when the Finance Agent's intake address is not configured (nothing recorded). Previews record the send as suppressed and never call the Finance Agent. A successful send adds a 'handoff' history entry. Never approves, pays or changes the request's status.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "payment, events and handoff (the send just made, with its outcome).",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Room membership required or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Paid or closed, or a send is in progress or just succeeded; nothing was sent.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "the Finance Agent's intake is not set up, or storage or membership verification is unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}/invoice": {
        "get": {
          "summary": "Download the invoice attached in the App",
          "description": "Room members, or the requester. Returns the file (PDF, PNG or JPEG) as an attachment. No writes.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "The invoice file.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Not allowed for this caller, or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "post": {
          "summary": "Attach or replace the invoice",
          "description": "Room members, or the requester while the request is requested or needs_info. multipart/form-data with one file field named invoice: PDF, PNG or JPEG (checked by content), up to 3 MB; no ID documents or tax forms. Replaces any earlier upload and adds a history entry.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "required": [
                    "invoice"
                  ],
                  "properties": {
                    "invoice": {
                      "type": "string",
                      "format": "binary"
                    }
                  }
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "ok.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Not allowed for this caller, or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Conflict; nothing was written. The message says why.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "413": {
              "description": "File too large.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        },
        "delete": {
          "summary": "Remove the invoice attached in the App",
          "description": "Same access as uploading. Adds a history entry.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "ok.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Not allowed for this caller, or cross-site request.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Conflict; nothing was written. The message says why.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}/approve": {
        "post": {
          "summary": "Approve a payment (designated approvers, in person)",
          "description": "Only designated approvers, signed in themselves; Agents, including an Agent acting for them, get 403. The request must be awaiting_approval, have an amount and no linked transfer, and expected_updated_at must equal its updated_at as shown. Records the approval with the exact payee, amount, currency, paying_entity and rail. Below two_approvals_from_usd in /api/settings/approval (other currencies at a deliberately high USD rate; unknown currencies always need two) one approval completes it; from that amount it needs two designated approvers. The approval that completes it moves the request to approved and is posted in the payment's thread as the approver's own message, waking the AP Agent (production only; previews record it as suppressed and post nothing). The AP Agent then hands Airwallex payments to the Finance Agent. Returns the request like GET.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": [
                    "expected_updated_at"
                  ],
                  "properties": {
                    "expected_updated_at": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "note": {
                      "type": "string",
                      "maxLength": 1000
                    }
                  },
                  "additionalProperties": false
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "The request with its approval state.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Only designated approvers, in person (not through an Agent).",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Not recorded: the request changed, is not waiting for approval, or you already approved these details. The message says why.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}/reject": {
        "post": {
          "summary": "Do not approve a payment (designated approvers, in person)",
          "description": "Same access and checks as approve. Requires a reason. Moves the request to needs_info with the reason as the next step, voids approvals given before it, and posts the decision in the thread as the approver's message so The AP Agent tells the requester (production only). Returns the request like GET.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": [
                    "expected_updated_at",
                    "reason"
                  ],
                  "properties": {
                    "expected_updated_at": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "reason": {
                      "type": "string",
                      "maxLength": 1000
                    }
                  },
                  "additionalProperties": false
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "The request with its approval state.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "400": {
              "description": "Invalid input.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Only designated approvers, in person (not through an Agent).",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Not recorded: the request changed, is not waiting for approval, or you already approved these details. The message says why.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      },
      "/api/payments/{paymentId}/approval-handoff": {
        "post": {
          "summary": "Post an approval to the thread again",
          "description": "Only the person who made the latest approval or rejection, in person. Posts the same message again when it did not reach the thread; Kylon treats the same request id as one message, so it is never posted twice. Returns the request like GET.",
          "parameters": [
            {
              "in": "path",
              "name": "paymentId",
              "required": true,
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "The request with its approval state.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "401": {
              "description": "Sign in to Kylon.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "403": {
              "description": "Only designated approvers, in person (not through an Agent).",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "404": {
              "description": "Payment request not found.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "409": {
              "description": "Not recorded: the request changed, is not waiting for approval, or you already approved these details. The message says why.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            },
            "503": {
              "description": "Storage or membership verification unavailable.",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};
