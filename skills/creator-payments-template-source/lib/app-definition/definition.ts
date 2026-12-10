import type { AppDefinition, ManifestField } from "@/lib/app-definition/types";
import {
  ACCOUNT_TYPE_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  POST_STATUS_OPTIONS,
  TAX_STATUS_OPTIONS,
} from "@/lib/creator/constants";

const text = (key: string, label: string, width = 180, extra: Partial<ManifestField> = {}): ManifestField => ({
  key, label, type: "text", width, ...extra,
});

const select = (key: string, label: string, options: readonly { id: string; label: string; color?: string }[], width = 140): ManifestField => ({
  key, label, type: "select", width, config: { options: options.map((o) => ({ ...o })) },
});

const date = (key: string, label: string): ManifestField => ({
  key, label, type: "date", width: 132, config: { include_time: false, date_format: "MMM D, YYYY" },
});

export const appDefinition: AppDefinition = {
  dataViewer: { mode: "required" },
  app: {
    id: "replace_with_real_kylon_app_id",
    name: "Creator Payments",
    description:
      "Public form where paid creators submit payout details (international bank transfer or Stripe; creators based in India use a PayPal invoice instead of bank transfer since 2026-11-17) and their published post links. Supports configurable payout splits (for example 100% after the post is live or milestone splits).",
    version: "1.0.0",
    baseUrl: "https://replace-with-real-kylon-app-url.invalid",
  },
  entities: [
    {
      id: "payment_details",
      label: "Payment details",
      pluralLabel: "Payment details",
      description:
        "One row per creator submission of payout details. A newer submission from the same X handle marks older unpaid rows superseded.",
      titleField: "x_handle",
      table: "payment_details",
      createdAtColumn: "created_at",
      updatedAtColumn: "updated_at",
      recordIdParam: "payment_detail_id",
      api: {
        list: "/api/payment-details",
        get: "/api/payment-details/{payment_detail_id}",
        update: "/api/payment-details/{payment_detail_id}",
      },
      listQueryParameters: [
        { name: "handle", schema: { type: "string" }, description: "Optional X handle (with or without @) to return only that creator's submissions." },
      ],
      fields: [
        text("x_handle", "X handle", 160, { required: true }),
        select("status", "Status", PAYMENT_STATUS_OPTIONS, 132),
        { key: "agreed_fee_usd", label: "Agreed fee", type: "currency", width: 120, config: { currency: "USD" } },
        select("payment_scope", "Covers", [
          { id: "1_post", label: "1 post" },
          { id: "1_quote", label: "1 quote" },
          { id: "1_post_3_quotes", label: "1 post + 3 quotes" },
          { id: "other", label: "Other" },
        ], 150),
        text("payment_scope_other", "Covers (other)", 220),
        select("payment_method", "Method", [
          { id: "bank_transfer", label: "Bank transfer", color: "cyan" },
          { id: "stripe", label: "Stripe", color: "purple" },
          { id: "paypal", label: "PayPal", color: "blue" },
        ], 132),
        text("full_name", "Legal name", 180, { required: true }),
        { key: "email", label: "Email", type: "email", width: 200 },
        text("phone", "Phone", 140),
        text("country", "Country", 90),
        select("payee_type", "Payee type", [
          { id: "individual", label: "Individual" },
          { id: "business", label: "Business" },
        ], 120),
        text("business_name", "Business name"),
        text("address_line1", "Address line 1", 220),
        text("address_line2", "Address line 2"),
        text("city", "City", 140),
        text("region", "State / region", 140),
        text("postal_code", "Postal code", 110),
        text("bank_account_holder", "Account holder", 200),
        text("bank_name", "Bank name", 200),
        text("bank_address", "Bank address", 220),
        text("bank_country", "Bank country", 100),
        text("account_currency", "Currency", 90),
        text("account_number", "Account no. / IBAN", 220),
        text("swift_bic", "SWIFT / BIC", 130),
        select("local_code_type", "Local code type", [
          { id: "aba_routing", label: "ABA routing" },
          { id: "ifsc", label: "IFSC" },
          { id: "sort_code", label: "Sort code" },
          { id: "bsb", label: "BSB" },
          { id: "transit_institution", label: "Transit + institution" },
          { id: "routing_number", label: "Routing number" },
          { id: "bank_code", label: "Bank / branch code" },
        ], 150),
        text("local_code", "Local code", 130),
        select("account_type", "Account type", ACCOUNT_TYPE_OPTIONS, 120),
        { key: "stripe_link_deposit", label: "Stripe link (first 50%)", type: "url", width: 220 },
        { key: "stripe_link_final", label: "Stripe link (final 50%)", type: "url", width: 220 },
        { key: "stripe_email", label: "Stripe email", type: "email", width: 200 },
        { key: "paypal_invoice_url", label: "PayPal invoice link", type: "url", width: 220 },
        select("tax_status", "Tax status", TAX_STATUS_OPTIONS, 200),
        { key: "fx_consent", label: "OK with local-currency payout", type: "checkbox", width: 150 },
        select("holder_relation", "Account belongs to", [
          { id: "self", label: "Creator" },
          { id: "company", label: "Creator's company" },
          { id: "other", label: "Someone else" },
        ], 150),
        text("holder_country", "Holder country", 110),
        { key: "holder_authorized", label: "Payout to holder authorized", type: "checkbox", width: 150 },
        text("notes", "Creator notes", 240),
        date("deposit_paid_on", "50% paid on"),
        date("final_paid_on", "Final paid on"),
        text("internal_notes", "Internal notes", 240),
      ],
      relationships: [
        { key: "posts", type: "has_many", entityId: "post_submissions", foreignKey: "payment_detail_id", label: "Posts" },
      ],
    },
    {
      id: "post_submissions",
      label: "Post submission",
      pluralLabel: "Post submissions",
      description:
        "Published post links creators submit after going live. Linked to the creator's latest payment details by X handle.",
      titleField: "x_handle",
      table: "post_submissions",
      createdAtColumn: "created_at",
      updatedAtColumn: "updated_at",
      recordIdParam: "post_submission_id",
      api: {
        list: "/api/post-submissions",
        get: "/api/post-submissions/{post_submission_id}",
        update: "/api/post-submissions/{post_submission_id}",
      },
      listQueryParameters: [
        { name: "handle", schema: { type: "string" }, description: "Optional X handle (with or without @) to return only that creator's posts." },
      ],
      fields: [
        text("x_handle", "X handle", 160, { required: true }),
        select("status", "Status", POST_STATUS_OPTIONS, 140),
        { key: "post_url", label: "Post link", type: "url", width: 260, required: true },
        text("extra_urls", "More links", 240),
        select("platform", "Platform", [
          { id: "x", label: "X", color: "gray" },
          { id: "linkedin", label: "LinkedIn", color: "blue" },
          { id: "other", label: "Other" },
        ], 110),
        date("posted_on", "Posted on"),
        { key: "email", label: "Email", type: "email", width: 200 },
        { key: "stripe_link_final", label: "Stripe link (final 50%)", type: "url", width: 220 },
        text("notes", "Creator notes", 240),
        text("payment_detail_id", "Payment details id", 170),
        text("internal_notes", "Internal notes", 240),
      ],
      relationships: [
        { key: "payment_details", type: "belongs_to", entityId: "payment_details", foreignKey: "payment_detail_id", label: "Payment details" },
      ],
    },
  ],
  openapi: {
    paths: {
      "/api/submissions/payment": {
        post: {
          summary: "Submit creator payment details (public)",
          description:
            "Public endpoint used by the creator form. Validates the payout fields for the chosen method (x_handle, full_name and email always; bank_transfer needs holder, bank, bank country, account number or IBAN, SWIFT/BIC except US, local routing code where required, and address; stripe needs a stripe.com payment link; paypal needs country IN and a paypal.com invoice link, and bank transfer to India is refused in favour of PayPal). Creates a payment_details row with status new and marks older unpaid rows for the same handle superseded. Not idempotent.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
          responses: {
            "201": { description: "Saved", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, id: { type: "string" } } } } } },
            "422": { description: "Validation failed; `fields` maps field keys to messages." },
            "429": { description: "Too many submissions from this address." },
          },
        },
      },
      "/api/submissions/post": {
        post: {
          summary: "Submit a published post link (public)",
          description:
            "Public endpoint used by the creator post form. Requires x_handle and post_url; email optional (an X status link, LinkedIn link or other https link). Links the row to the creator's latest non-superseded payment details by handle. Not idempotent.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
          responses: {
            "201": { description: "Saved" },
            "422": { description: "Validation failed; `fields` maps field keys to messages." },
            "429": { description: "Too many submissions from this address." },
          },
        },
      },
      "/api/team/me": {
        get: {
          summary: "Whether the caller is on the workspace team",
          description: "Returns { team, admin }. team is true for workspace members and agents; admin is true only for payment admins (configured in PAYMENT_ADMIN_IDS). The pages use it to show the team view and payment vs post check links.",
          responses: { "200": { description: "OK", content: { "application/json": { schema: { type: "object", properties: { team: { type: "boolean" }, admin: { type: "boolean" } } } } } } },
        },
      },
      "/api/team/x-sync": {
        get: {
          summary: "Launch roster X posting status (payment admins only)",
          description: "Confirmed launch roster (core and partner tiers) with each handle's quote of the launch post from the quotes the Automation has synced so far, plus the latest synced_at. Read-only.",
          responses: { "200": { description: "Roster status" }, "403": { description: "Caller is not a payment admin." } },
        },
        post: {
          summary: "Save one X quote sync (payment admins only)",
          description: "Used by the 10-minute Automation. Body { posts: [{ tweet_id, handle, quoted_post_id, posted_at?, views?, likes? }], complete: boolean }. Upserts by tweet_id and records a sync run. Idempotent per tweet.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
          responses: { "200": { description: "Saved" }, "422": { description: "Validation failed." }, "403": { description: "Caller is not a payment admin." } },
        },
      },
      "/api/team/board": {
        get: {
          summary: "Live launch payment board (payment admins only)",
          description:
            "Every paid creator for the active launch campaign (confirmed roster plus anyone who filled in payment details) with posting status (synced X quote or submitted link), latest payment details status and missing payout fields, and Vendor Payments requests mirrored by the 10-minute Automation. group is chase (posted, no payment details), ready (posted and filled, no payment request), inflight, waiting (not posted) or paid. Never returns bank account numbers. Read-only.",
          responses: { "200": { description: "Board summary and people" }, "403": { description: "Caller is not a payment admin." } },
        },
      },
      "/api/team/vp-sync": {
        post: {
          summary: "Mirror Vendor Payments creator requests (payment admins only)",
          description:
            "Used by the 10-minute Automation. Body { tickets: [{ id, ref_no, payee, category, status, amount, currency, next_step, requested_on, paid_on, updated_at }] } with the complete Vendor Payments listing. Upserts by Vendor Payments id, removes ids missing from the listing and records a sync run. Rejects an empty listing. Idempotent. Vendor Payments remains the owner; this copy only feeds the board.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
          responses: { "200": { description: "Saved" }, "422": { description: "Validation failed." }, "403": { description: "Caller is not a payment admin." } },
        },
      },
      "/api/team/match": {
        get: {
          summary: "Payment vs post check (payment admins only)",
          description:
            "One row per creator handle: latest non-superseded payment details joined with every submitted post, and each X post checked live through X's public embed endpoint (live or not found, posted by the same handle, quotes the launch post). verdict is ready, check, no_post, no_payment or paid; issues lists what failed. Read-only; X results are cached 5 minutes, pass fresh=1 to recheck. Returns 403 admin_only for anyone outside the payment admin list.",
          parameters: [{ name: "fresh", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Bypass the 5-minute X check cache." }],
          responses: {
            "200": { description: "Comparison rows", content: { "application/json": { schema: { type: "object", properties: { checked_at: { type: "string" }, launch_post_ids: { type: "array", items: { type: "string" } }, rows: { type: "array", items: { type: "object" } } } } } } },
            "403": { description: "Caller is not a payment admin." },
          },
        },
      },
    },
  },
};
