import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyChain } from "../../receipts.ts";
import { ManualClock } from "../src/clock.ts";
import { MockVaultWorld, parsePayment, parsePolicy } from "../src/mockVault.ts";
import { VaultError, type CheckResult, type ForgetResult, type Policy, type VaultStatus } from "../src/types.ts";
import { loadDemoPolicy } from "./helpers.ts";

const T0 = 1_797_600_000;

function setup() {
  const clock = new ManualClock(T0);
  const world = new MockVaultWorld({ clock: clock.now });
  const owner = world.owner();
  const agent = world.agent();
  return { clock, world, owner, agent };
}

async function rejectsWith(fn: () => Promise<unknown>, code: string, pattern?: RegExp): Promise<void> {
  await assert.rejects(fn, (e: unknown) => {
    assert.ok(e instanceof VaultError, `expected VaultError, got ${String(e)}`);
    assert.equal(e.code, code);
    if (pattern) assert.match(e.message, pattern);
    return true;
  });
}

test("policy validation mirrors the contract rules", () => {
  const policy = loadDemoPolicy();
  assert.equal(parsePolicy(policy).currency, "GBP");

  assert.throws(() => parsePolicy({ ...policy, currency: "gbp" }), /invalid policy: currency must be a three-letter uppercase/);
  assert.throws(() => parsePolicy({ ...policy, auto_approve_cents: 6000 }), /auto_approve_cents must not exceed hold_limit_cents/);
  assert.throws(() => parsePolicy({ ...policy, monthly_limit_cents: 4000 }), /monthly_limit_cents must be at least hold_limit_cents/);
  assert.throws(() => parsePolicy({ ...policy, allowed_categories: [] }), /allowed_categories must list between 1 and 16/);
  assert.throws(() => parsePolicy({ ...policy, allowed_categories: ["groceries", "groceries"] }), /must not repeat/);
  assert.throws(() => parsePolicy({ ...policy, blocked_merchants: ["Bet365"] }), /lowercase slug/);
  assert.throws(() => parsePolicy({ ...policy, daily_limit: 0 }), /daily_limit must be between 1 and 1000/);
  assert.throws(() => parsePolicy({ ...policy, hold_ttl_secs: 30 }), /hold_ttl_secs must be between 60 and 604800/);
  assert.throws(() => parsePolicy({ ...policy, surprise: 1 }), /unknown field `surprise`/);
});

test("payment validation mirrors the contract rules", () => {
  const ok = { amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries" };
  assert.deepEqual(parsePayment(ok), ok);
  assert.throws(() => parsePayment({ ...ok, amount_cents: 0 }), /amount_cents must be between 1 and 1000000000000/);
  assert.throws(() => parsePayment({ ...ok, amount_cents: 1.5 }), /amount_cents must be between/);
  assert.throws(() => parsePayment({ ...ok, currency: "GB" }), /currency must be/);
  assert.throws(() => parsePayment({ ...ok, merchant: "Tesco" }), /merchant must be/);
  assert.throws(() => parsePayment({ ...ok, category: "groceries!" }), /category must be/);
  assert.throws(() => parsePayment({ ...ok, payment_id: "P-1" }), /payment_id must be/);
  assert.throws(() => parsePayment({ ...ok, extra: true }), /unknown field `extra`/);
});

test("allow band charges the ledger, sets a marker and yields a verifiable receipt", async () => {
  const { owner, agent } = setup();
  await owner.invoke("set-policy", loadDemoPolicy());

  const res = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1",
  });
  assert.equal(res.verdict, "ALLOW");
  assert.deepEqual(res.reasons, ["auto_approve"]);
  assert.equal(res.payment_id, "p-1");
  assert.equal(res.hold, null);
  assert.equal(res.receipt?.seq, 1);
  assert.equal(res.receipt?.prev_head, "0".repeat(64));

  const st = await owner.invoke<VaultStatus>("status", {});
  assert.equal(st.spent_cents, 1250);
  assert.equal(st.txn_count, 1);
  assert.equal(st.day, "2026-12-18");
  assert.equal(st.day_txn_count, 1);
  assert.equal(st.monthly_remaining_cents, 23750);
  assert.equal(st.chain.seq, 1);
  assert.equal(st.chain.head, res.receipt?.head);

  const replay = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1",
  });
  assert.equal(replay.verdict, "BLOCK");
  assert.deepEqual(replay.reasons, ["duplicate_payment"]);
  assert.equal(replay.receipt?.seq, 2);
});

test("hold lifecycle: create, self-approval refused, owner approves, mismatch blocks", async () => {
  const { owner, agent, clock } = setup();
  await owner.invoke("set-policy", loadDemoPolicy());
  const payment = { amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2" };

  const hold = await agent.invoke<CheckResult>("check-payment", payment);
  assert.equal(hold.verdict, "HOLD");
  assert.deepEqual(hold.reasons, ["guardian_approval_required"]);
  assert.equal(hold.hold?.amount_cents, 4200);
  assert.equal(hold.hold?.expires_at, T0 + 86_400);

  const selfApprove = await agent.invoke<CheckResult>("check-payment", { ...payment, guardian_approved: true });
  assert.equal(selfApprove.verdict, "HOLD");
  assert.deepEqual(selfApprove.reasons, ["guardian_approval_required", "approval_requires_owner"]);

  const mismatch = await agent.invoke<CheckResult>("check-payment", { ...payment, amount_cents: 4300 });
  assert.equal(mismatch.verdict, "BLOCK");
  assert.deepEqual(mismatch.reasons, ["hold_mismatch"]);

  const approved = await owner.invoke<CheckResult>("check-payment", { ...payment, guardian_approved: true });
  assert.equal(approved.verdict, "ALLOW");
  assert.deepEqual(approved.reasons, ["guardian_approved"]);
  assert.equal(approved.hold, null);

  const st = await owner.invoke<VaultStatus>("status", {});
  assert.equal(st.spent_cents, 4200);

  // A hold left alone expires; the next check refreshes the window.
  const hold2 = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-3",
  });
  assert.equal(hold2.verdict, "HOLD");
  clock.advance(86_401);
  const expired = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-3",
  });
  assert.equal(expired.verdict, "HOLD");
  assert.deepEqual(expired.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(expired.hold?.expires_at, clock.now() + 86_400);
});

test("hard blocks and the two spend ceilings (with reason codes)", async () => {
  const { owner, agent, clock } = setup();
  await owner.invoke("set-policy", { ...loadDemoPolicy(), daily_limit: 2 });

  const cases: Array<[Record<string, unknown>, string]> = [
    [{ amount_cents: 900, currency: "USD", merchant: "tesco", category: "groceries", payment_id: "b1" }, "currency_mismatch"],
    [{ amount_cents: 900, currency: "GBP", merchant: "bet365", category: "groceries", payment_id: "b2" }, "merchant_blocked"],
    [{ amount_cents: 900, currency: "GBP", merchant: "corner-shop", category: "groceries", payment_id: "b3" }, "merchant_not_allowed"],
    [{ amount_cents: 900, currency: "GBP", merchant: "tesco", category: "gambling", payment_id: "b4" }, "category_not_allowed"],
    [{ amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "b5" }, "amount_above_hold_limit"],
  ];
  for (const [payment, reason] of cases) {
    const res = await agent.invoke<CheckResult>("check-payment", payment);
    assert.equal(res.verdict, "BLOCK");
    assert.deepEqual(res.reasons, [reason]);
  }

  // daily_limit = 2
  for (const pid of ["d1", "d2"]) {
    const res = await agent.invoke<CheckResult>("check-payment", {
      amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: pid,
    });
    assert.equal(res.verdict, "ALLOW");
  }
  const daily = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "d3",
  });
  assert.deepEqual(daily.reasons, ["daily_limit_reached"]);

  // next day the daily cap resets; monthly budget still binds (spent 1000, limit 5000)
  await owner.invoke("set-policy", { ...loadDemoPolicy(), monthly_limit_cents: 5000 });
  // 1000 spent + 4200 = 5200 > 5000 → blocked before any hold is created
  const monthly = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "m1",
  });
  assert.equal(monthly.verdict, "BLOCK");
  assert.deepEqual(monthly.reasons, ["monthly_limit_exceeded"]);
  clock.advance(1);
});

test("no policy: BLOCK no_policy without a receipt or chain advance", async () => {
  const { owner, agent } = setup();
  const res = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-99",
  });
  assert.equal(res.verdict, "BLOCK");
  assert.deepEqual(res.reasons, ["no_policy"]);
  assert.equal(res.payment_id, "p-99");
  assert.equal(res.receipt, null);
  assert.equal(res.hold, null);
  const st = await owner.invoke<VaultStatus>("status", {});
  assert.equal(st.has_policy, false);
  assert.equal(st.chain.seq, 0);
});

test("minted hold ids and hold cache scoping", async () => {
  const { owner, agent } = setup();
  await owner.invoke("set-policy", loadDemoPolicy());
  const first = await agent.invoke<CheckResult>("check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education",
  });
  assert.equal(first.verdict, "HOLD");
  assert.equal(first.payment_id, "hold-1");
  assert.equal(first.receipt?.payment_id, "hold-1");
  const approved = await owner.invoke<CheckResult>("check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education",
    payment_id: "hold-1", guardian_approved: true,
  });
  assert.equal(approved.verdict, "ALLOW");
});

test("forget erases policy, chain, ledgers, holds, markers and the 0.1.0 legacy row", async () => {
  const { owner, agent, world } = setup();
  world.seedLegacyRow();
  await owner.invoke("set-policy", loadDemoPolicy());
  await agent.invoke("check-payment", { amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1" });
  await agent.invoke("check-payment", { amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2" });

  const forgotten = await owner.invoke<ForgetResult>("forget", {});
  // policy 1 + chain 1 + ledger 1 + hold 1 + executed marker 1 + legacy row 1
  assert.equal(forgotten.complete, true);
  assert.equal(forgotten.deleted, 6);

  const st = await owner.invoke<VaultStatus>("status", {});
  assert.equal(st.has_policy, false);
  assert.equal(st.spent_cents, 0);
  assert.equal(st.chain.seq, 0);
  assert.equal(st.chain.head, "0".repeat(64));
});

test("the delegated agent is refused every owner-only function", async () => {
  const { agent } = setup();
  await rejectsWith(() => agent.invoke("set-policy", loadDemoPolicy()), "function_not_delegated");
  await rejectsWith(() => agent.invoke("status", {}), "function_not_delegated");
  await rejectsWith(() => agent.invoke("forget", {}), "function_not_delegated");
});

test("receipts form a tamper-evident chain verified by receipts.ts", async () => {
  const { owner, agent } = setup();
  await owner.invoke("set-policy", loadDemoPolicy());
  const payments = [
    { amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "c-1" },
    { amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "c-2" },
    { amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "c-3" },
  ];
  const receipts: import("../src/types.ts").Receipt[] = [];
  for (const p of payments) {
    const res = await agent.invoke<CheckResult>("check-payment", p);
    assert.ok(res.receipt);
    if (res.receipt) receipts.push(res.receipt);
  }
  const check = verifyChain(receipts);
  assert.equal(check.ok, true, check.detail);
  const tampered = JSON.parse(JSON.stringify(receipts));
  tampered[1].amount_cents = 42;
  assert.equal(verifyChain(tampered).ok, false);
});
