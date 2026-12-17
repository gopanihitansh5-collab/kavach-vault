import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyChain } from "../../receipts.ts";
import type { Receipt } from "../../receipts.ts";
import { readFixture, runScenarioOnMock, type ScenarioOutcome, type ScenarioStep } from "./helpers.ts";

const scenario = readFixture<{ steps: ScenarioStep[] }>("parity_scenario.json");
const expected = readFixture<ScenarioOutcome[]>("parity_expected.json");

test("TS mock matches the Rust contract logic byte-for-byte on all parity scenario steps", async () => {
  assert.equal(scenario.steps.length, expected.length);
  const actual = await runScenarioOnMock(scenario.steps);

  for (let i = 0; i < expected.length; i++) {
    assert.deepEqual(
      actual[i],
      expected[i],
      `step ${i + 1} (${scenario.steps[i].call} as ${scenario.steps[i].caller}) diverged from the Rust contract`,
    );
  }
});

test("parity fixture covers every verdict, reason code and the erasure reset", () => {
  const reasons = new Set<string>();
  const verdicts = new Set<string>();
  for (const out of expected) {
    if (!out.ok) continue;
    const r = out.result as any;
    if (typeof r.verdict === "string") verdicts.add(r.verdict);
    if (Array.isArray(r.reasons)) for (const reason of r.reasons) reasons.add(reason);
  }
  assert.deepEqual([...verdicts].sort(), ["ALLOW", "BLOCK", "HOLD"]);
  for (const code of [
    "auto_approve",
    "guardian_approved",
    "guardian_approval_required",
    "approval_requires_owner",
    "currency_mismatch",
    "merchant_blocked",
    "merchant_not_allowed",
    "category_not_allowed",
    "duplicate_payment",
    "hold_mismatch",
    "amount_above_hold_limit",
    "monthly_limit_exceeded",
    "daily_limit_reached",
    "hold_expired",
    "no_policy",
  ]) {
    assert.ok(reasons.has(code), `fixture should exercise reason code ${code}`);
  }
  const errors = expected.filter((o) => !o.ok).map((o) => o.error?.code);
  assert.ok(errors.includes("invalid_policy"));
  assert.ok(errors.includes("invalid_payment"));
  assert.ok(errors.includes("function_not_delegated"));

  // forget deleted 9 rows (policy + chain + ledger + 6 executed markers)
  const forget = expected.find((o) => o.ok && (o.result as any).deleted !== undefined);
  assert.equal((forget?.result as any).deleted, 9);
});

test("parity fixture receipts form one verified chain matching the on-chain head before forget", () => {
  const receipts: Receipt[] = [];
  for (const out of expected) {
    if (!out.ok) continue;
    const r = out.result as any;
    if (r.receipt) receipts.push(r.receipt as Receipt);
  }
  assert.equal(receipts.length, 25);
  const check = verifyChain(receipts);
  assert.equal(check.ok, true, check.detail);

  // The status step right before forget reports the same head and seq.
  const statuses = expected
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => o.ok && (o.result as any).has_policy !== undefined && (o.result as any).chain?.seq === 25);
  assert.equal(statuses.length, 1);
  assert.equal((statuses[0].o.result as any).chain.head, receipts[receipts.length - 1].head);

  // After forget the chain restarts at genesis.
  const last = expected[expected.length - 1];
  assert.equal(last.ok, true);
  assert.equal((last.result as any).chain.seq, 0);
  assert.equal((last.result as any).chain.head, "0".repeat(64));
});
