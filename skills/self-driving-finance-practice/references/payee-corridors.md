# International Payee Corridor Requirements (Airwallex Baseline)

Collect every field in the relevant row **before** posting an approval card so transfers are not rejected after sign-off. Always confirm live provider requirements when paying a new corridor.

## Always required (every corridor)

- **Legal account name (`account_name`)** copied verbatim from the bank statement or online banking profile (first and last name for `PERSONAL`; registered company name for `COMPANY`).
- **Payee's own postal address**: street, city, country, and postcode (unless noted below). Do not copy a payment provider's address (such as Wise's office address) from a payment request page.
- **Payee type**: `PERSONAL` or `COMPANY` (determines the bank schema).
- **Optional but helpful**: payee email and date of birth (for personal accounts).

## Per-corridor bank and address requirements

| Payout | Rail | Bank details required | Extra address or ID fields |
|---|---|---|---|
| USD to US bank | LOCAL (ACH) | ABA routing number, account number, account type (Checking or Savings; confirm from source, never guess) | State |
| USD to US bank | SWIFT | SWIFT/BIC, account number | State |
| USD to Hong Kong bank | SWIFT or LOCAL | SWIFT/BIC, account number | None (postcode not required) |
| HKD to Hong Kong | LOCAL (FPS) | Bank code (routing), account number | None (postcode not required) |
| CNY to China | LOCAL | Bank code (routing), bank name, account number | State, postcode; PERSONAL needs ID type + ID number; COMPANY needs business registration number |
| SGD to Singapore | LOCAL | SWIFT/BIC, account number | None |
| EUR to DE / FR / BE (SEPA) | LOCAL | IBAN | None |
| GBP to UK | LOCAL | Sort code, account number | None |
| CAD to Canada | LOCAL | Institution number and transit number (two values), account number | State |
| AUD to Australia | LOCAL | BSB, account number | State |
| INR to India | LOCAL | 11-character IFSC, account number | State, 6-digit postcode, RBI purpose code |
| IDR to Indonesia | LOCAL | SWIFT/BIC, account number | None |
| PHP to Philippines | LOCAL | SWIFT/BIC, account number | None |
| NGN to Nigeria | LOCAL | SWIFT/BIC, account number | State, postcode |
| BDT to Bangladesh | LOCAL | 9-digit routing number, account number | PERSONAL only; 4-digit postcode, no state |

## Critical corridor gotchas

1. **Paying entity follows the receiving bank's country, not the payee's residence**: a US receiving bank account (including a Wise USD US account held by a payee living in Asia or Europe) should be paid from your US entity rather than converting out of a non-USD entity. Switching entities requires re-issuing the invoice header and re-approving.
2. **Tax forms by entity**: paying a non-US individual from a US entity typically requires a W-8BEN; paying from a non-US entity does not follow US W-8BEN rules. Confirm with your tax advisor.
3. **US ACH account type**: live preflight requires explicit `Checking` or `Savings`. Never assume Checking without confirmation from the payee or bank document.
4. **Unsupported combinations**: Bangladesh `COMPANY` local payouts and `USD LOCAL` to a Singapore bank or certain Indonesian banks are not supported by standard Airwallex schemas; ask for an alternate account or local currency corridor.
5. **Hong Kong USD**: even `LOCAL` USD transfers to Hong Kong require `SWIFT/BIC` rather than a domestic routing number, and may still incur small wire/correspondent fees.
6. **Wise and Payoneer accounts**: treat Wise/Payoneer USD receiving details as standard US ACH (collect routing + account number + account type from the account details screen, never a `wise.com/pay` link). Wise EUR accounts use Belgian IBANs and still require the payee's own residential address.
7. **India bank payouts and RBI purpose codes**:
   - Bank transfers to India require an accurate RBI purpose code matching the real deliverable (for example `P1007` for advertising/marketing). Omitting it causes intermediary bank holds and costly amendment fees.
   - Standard USD SWIFT often lacks a dedicated purpose-code field; prefer `INR LOCAL` to the payee's own INR account (mapping Airwallex reason `other_services` to marketing/PC10 and adding `"P1007 advertising/marketing"` in the reference), OR use a **PayPal invoice** for creator payouts in India (see `creator-payouts.md`).
8. **Canada**: always collect the payee's postal code; omitting it frequently fails validation on both `LOCAL` and `SWIFT`.
