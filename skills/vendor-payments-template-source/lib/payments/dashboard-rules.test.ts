import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateState, lastMonths, paidByMonth, topPayees, type PaidRow } from "@/lib/payments/dashboard-rules";

const toUsd = (amount: string, currency: string) => currency === "USD" ? Number(amount) : currency === "EUR" ? Number(amount) * 2 : null;
const row = (month: string, payee: string, amount: string, currency = "USD", payments = 1): PaidRow => ({ month, payee, amount, currency, payments });

test("months run up to this one, across a new year", () => {
 assert.deepEqual(lastMonths("2027-02-09", 4), ["2026-11", "2026-12", "2027-01", "2027-02"]);
});
test("paid by month adds currencies in USD and keeps empty months", () => {
 assert.deepEqual(paidByMonth([row("2026-11", "A", "10"), row("2026-11", "B", "5", "EUR"), row("2026-01", "A", "99")], ["2026-10", "2026-11"], toUsd), [{ month: "2026-10", usd: 0 }, { month: "2026-11", usd: 20 }]);
});
test("one payee spelled two ways is one payee; an unknown currency is left out", () => {
 assert.deepEqual(topPayees([row("m", "Acme ", "10"), row("m", "acme", "10", "EUR", 2), row("m", "Zed", "25"), row("m", "Coin", "999", "XYZ")], toUsd, 5),
  [{ payee: "Acme", usd: 30, payments: 3 }, { payee: "Zed", usd: 25, payments: 1 }]);
});
test("a pair is stopped when one was closed, and paid twice only when both were paid", () => {
 assert.equal(duplicateState("closed", "paid"), "stopped");
 assert.equal(duplicateState("awaiting_approval", "paid"), "to_check");
 assert.equal(duplicateState("paid", "paid"), "paid_twice");
 assert.equal(duplicateState("closed", "closed"), null);
});
