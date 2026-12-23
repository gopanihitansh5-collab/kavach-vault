import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { ManualClock } from "../src/clock.ts";
import { buildDemoApp, createDemoServer } from "../src/demoServer.ts";
import {
  buildTractionArtifact,
  buildTractionModel,
  formatCredits,
  parseHousehold6Log,
  parseHousehold7Log,
  parseHousehold8Log,
  parseHousehold9Log,
  parseHousehold10Log,
  parseHousehold11Log,
  parseHousehold12Log,
  parseHousehold13Log,
  parseHousehold14Log,
  parseHousehold15Log,
  parseHousehold16Log,
  parseHousehold17Log,
  parseHousehold18Log,
  parseStep7Log,
  RECORDED_CREDITS,
  RECORDED_IDENTITIES,
  renderTractionHtml,
  TRACTION_SOURCE,
} from "../src/traction.ts";
import { loadDemoPolicy, repoRoot } from "./helpers.ts";

const T0 = 1_797_600_000;

test("traction: parseStep7Log reads the 17 real receipts with callers and verdicts", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.log), "utf8");
  const receipts = parseStep7Log(text);
  assert.equal(receipts.length, 17);
  assert.deepEqual(receipts.map((r) => r.seq), Array.from({ length: 17 }, (_, i) => i + 1));

  const agent = receipts.filter((r) => r.caller === "agent");
  const owner = receipts.filter((r) => r.caller === "owner");
  assert.equal(agent.length, 13);
  assert.equal(owner.length, 4);
  assert.deepEqual(owner.map((r) => r.seq), [7, 11, 13, 16]);

  const verdicts = receipts.reduce<Record<string, number>>((acc, r) => {
    acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(verdicts, { ALLOW: 6, HOLD: 5, BLOCK: 6 });

  const bySeq = new Map(receipts.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(6)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["duplicate_payment"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(17)?.reasons, ["monthly_limit_exceeded"]);
  assert.ok(receipts.every((r) => /^[0-9a-f]{12}…$/.test(r.head_short)), "every receipt line carries a head prefix");

  // The after-forget check (BLOCK no_policy) carries no receipt, and neither does an HTTP 400.
  assert.equal(receipts.some((r) => r.payment_id === "p-99"), false);
});

test("traction: parse household 2 log reads the 5 real receipts", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household2), "utf8");
  const receipts = parseStep7Log(text);
  assert.equal(receipts.length, 5);
  assert.deepEqual(receipts.map((r) => r.seq), [1, 2, 3, 4, 5]);
  assert.ok(receipts.every((r) => r.caller === "agent"));
  const bySeq = new Map(receipts.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(5)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["merchant_blocked"]);
});

test("traction: parse household 3 log reads the 9 real receipts (teen allowance policy)", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household3), "utf8");
  const receipts = parseStep7Log(text);
  assert.equal(receipts.length, 9);
  assert.deepEqual(receipts.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(receipts.every((r) => r.caller === "agent"));
  const bySeq = new Map(receipts.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(3)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["daily_limit_reached"]);
});

test("traction: parse household 4 log reads the 11 real receipts (student budget, 60 s hold TTL)", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household4), "utf8");
  const receipts = parseStep7Log(text);
  assert.equal(receipts.length, 11);
  assert.deepEqual(receipts.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.ok(receipts.every((r) => r.caller === "agent"));
  const bySeq = new Map(receipts.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["daily_limit_reached"]);
});

test("traction: parse household 5 log reads the 12 real receipts (elder scam-shield)", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household5), "utf8");
  const receipts = parseStep7Log(text);
  assert.equal(receipts.length, 12);
  assert.deepEqual(receipts.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.ok(receipts.every((r) => r.caller === "agent"));
  const bySeq = new Map(receipts.map((r) => [r.seq, r]));
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["daily_limit_reached"]);
});

test("traction: parse household 6 log reads 15 receipts across TWO agents sharing one vault (8 Mum + 6 Dad + 1 owner)", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household6), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 15);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 15 }, (_, i) => i + 1));

  const h6 = parseHousehold6Log(text);
  assert.deepEqual(h6.mum.map((r) => r.seq), [1, 3, 6, 8, 9, 11, 13, 15]);
  assert.deepEqual(h6.dad.map((r) => r.seq), [2, 4, 7, 10, 12, 14]);
  assert.deepEqual(h6.owner.map((r) => r.seq), [5]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 14);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h6.mum), { ALLOW: 4, HOLD: 1, BLOCK: 3 });
  assert.deepEqual(v(h6.dad), { ALLOW: 3, HOLD: 1, BLOCK: 2 });
  assert.deepEqual(v(h6.owner), { ALLOW: 1 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["duplicate_payment"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(15)?.reasons, ["monthly_limit_exceeded"]);
  assert.equal(bySeq.get(14)?.caller, "agent");
  assert.equal(bySeq.get(5)?.caller, "owner");
});

test("traction: parse household 7 log reads 18 receipts across TWO agents sharing one care pot (9 Nani + 7 Carer + 2 owner)", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household7), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 18);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 18 }, (_, i) => i + 1));

  const h7 = parseHousehold7Log(text);
  assert.deepEqual(h7.nani.map((r) => r.seq), [1, 3, 5, 7, 10, 12, 13, 16, 18]);
  assert.deepEqual(h7.carer.map((r) => r.seq), [2, 6, 8, 9, 11, 15, 17]);
  assert.deepEqual(h7.owner.map((r) => r.seq), [4, 14]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 16);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h7.nani), { ALLOW: 2, HOLD: 3, BLOCK: 4 });
  assert.deepEqual(v(h7.carer), { ALLOW: 2, HOLD: 1, BLOCK: 4 });
  assert.deepEqual(v(h7.owner), { ALLOW: 2 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // seq 2: no payment_id in the request -> the contract mints "hold-1" and returns it
  assert.equal(bySeq.get(2)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(2)?.payment_id, "hold-1");
  assert.equal(bySeq.get(2)?.caller, "agent");
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(4)?.caller, "owner");
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(4)?.payment_id, "hold-1");
  assert.deepEqual(bySeq.get(5)?.reasons, ["duplicate_payment"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(10)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(13)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(14)?.caller, "owner");
  assert.deepEqual(bySeq.get(17)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(18)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 8 log reads 17 receipts (13 Builder + 4 owner) on the renovation pot", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household8), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 17);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 17 }, (_, i) => i + 1));

  const h8 = parseHousehold8Log(text);
  assert.deepEqual(h8.builder.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 14, 16, 17]);
  assert.deepEqual(h8.owner.map((r) => r.seq), [9, 10, 13, 15]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 13);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h8.builder), { ALLOW: 1, HOLD: 4, BLOCK: 8 });
  assert.deepEqual(v(h8.owner), { ALLOW: 3, HOLD: 1 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  // seq 9: the OWNER's approval arrives after the 60 s hold TTL -> refused, hold renewed instead
  assert.equal(bySeq.get(9)?.caller, "owner");
  assert.equal(bySeq.get(9)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(9)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(bySeq.get(10)?.caller, "owner");
  assert.deepEqual(bySeq.get(10)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["duplicate_payment"]);
  // seq 12: no payment_id in the request -> the contract mints "hold-1" and returns it
  assert.equal(bySeq.get(12)?.payment_id, "hold-1");
  assert.equal(bySeq.get(12)?.verdict, "HOLD");
  assert.equal(bySeq.get(13)?.caller, "owner");
  assert.deepEqual(bySeq.get(13)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(13)?.payment_id, "hold-1");
  assert.deepEqual(bySeq.get(16)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(17)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 9 log reads 18 receipts (14 Papa + 4 owner) on the INR pension pot", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household9), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 18);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 18 }, (_, i) => i + 1));

  const h9 = parseHousehold9Log(text);
  assert.deepEqual(h9.papa.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 15, 17, 18]);
  assert.deepEqual(h9.owner.map((r) => r.seq), [10, 11, 14, 16]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 14);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h9.papa), { ALLOW: 1, HOLD: 4, BLOCK: 9 });
  assert.deepEqual(v(h9.owner), { ALLOW: 3, HOLD: 1 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  // seq 9: a GBP request against the INR pot -> the policy currency is enforced live
  assert.deepEqual(bySeq.get(9)?.reasons, ["currency_mismatch"]);
  assert.equal(bySeq.get(9)?.verdict, "BLOCK");
  // seq 10: the OWNER's approval arrives after the 60 s hold TTL -> refused, hold renewed instead
  assert.equal(bySeq.get(10)?.caller, "owner");
  assert.equal(bySeq.get(10)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(10)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(bySeq.get(11)?.caller, "owner");
  assert.deepEqual(bySeq.get(11)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["duplicate_payment"]);
  // seq 13: no payment_id in the request -> the contract mints "hold-1" and returns it
  assert.equal(bySeq.get(13)?.payment_id, "hold-1");
  assert.equal(bySeq.get(13)?.verdict, "HOLD");
  assert.equal(bySeq.get(14)?.caller, "owner");
  assert.deepEqual(bySeq.get(14)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(14)?.payment_id, "hold-1");
  assert.deepEqual(bySeq.get(17)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(18)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 10 log reads 20 receipts (15 Léa + 5 owner) on the EUR travel pot, incl. the first live set-policy tightening", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household10), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 20);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 20 }, (_, i) => i + 1));

  const h10 = parseHousehold10Log(text);
  assert.deepEqual(h10.lea.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 15, 17, 19, 20]);
  assert.deepEqual(h10.owner.map((r) => r.seq), [10, 11, 14, 16, 18]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 15);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h10.lea), { ALLOW: 1, HOLD: 5, BLOCK: 9 });
  assert.deepEqual(v(h10.owner), { ALLOW: 4, HOLD: 1 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  // seq 9: a GBP request against the EUR pot -> the policy currency is enforced live
  assert.deepEqual(bySeq.get(9)?.reasons, ["currency_mismatch"]);
  assert.equal(bySeq.get(9)?.verdict, "BLOCK");
  // seq 10: the OWNER's approval arrives after the 60 s hold TTL -> refused, hold renewed instead
  assert.equal(bySeq.get(10)?.caller, "owner");
  assert.equal(bySeq.get(10)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(10)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(bySeq.get(11)?.caller, "owner");
  assert.deepEqual(bySeq.get(11)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["duplicate_payment"]);
  // seq 13: no payment_id in the request -> the contract mints "hold-1" and returns it
  assert.equal(bySeq.get(13)?.payment_id, "hold-1");
  assert.equal(bySeq.get(13)?.verdict, "HOLD");
  assert.equal(bySeq.get(14)?.caller, "owner");
  assert.deepEqual(bySeq.get(14)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(14)?.payment_id, "hold-1");
  // seq 15: after the owner's mid-run set-policy tightening (auto ≤ €30 → ≤ €10, no reset), the
  // same €18 cafe charge that auto-approved at seq 1 now opens a HOLD instead
  assert.equal(bySeq.get(15)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(15)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(16)?.caller, "owner");
  assert.deepEqual(bySeq.get(16)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(17)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(18)?.caller, "owner");
  assert.deepEqual(bySeq.get(18)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(19)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(20)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 11 log reads 19 receipts (16 Sam + 3 owner) on the USD campus pot, incl. the first live set-policy loosening", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household11), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 19);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 19 }, (_, i) => i + 1));

  const h11 = parseHousehold11Log(text);
  assert.deepEqual(h11.sam.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 15, 16, 17, 18, 19]);
  assert.deepEqual(h11.owner.map((r) => r.seq), [10, 11, 14]);
  assert.ok(all.filter((r) => r.caller === "agent").length === 16);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h11.sam), { ALLOW: 3, HOLD: 4, BLOCK: 9 });
  assert.deepEqual(v(h11.owner), { ALLOW: 2, HOLD: 1 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(5)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["amount_above_hold_limit"]);
  // seq 9: a GBP request against the USD pot -> the policy currency is enforced live
  assert.deepEqual(bySeq.get(9)?.reasons, ["currency_mismatch"]);
  assert.equal(bySeq.get(9)?.verdict, "BLOCK");
  // seq 10: the OWNER's approval arrives after the 60 s hold TTL -> refused, hold renewed instead
  assert.equal(bySeq.get(10)?.caller, "owner");
  assert.equal(bySeq.get(10)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(10)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(bySeq.get(11)?.caller, "owner");
  assert.deepEqual(bySeq.get(11)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["duplicate_payment"]);
  // seq 13: no payment_id in the request -> the contract mints "hold-1" and returns it
  assert.equal(bySeq.get(13)?.payment_id, "hold-1");
  assert.equal(bySeq.get(13)?.verdict, "HOLD");
  assert.equal(bySeq.get(14)?.caller, "owner");
  assert.deepEqual(bySeq.get(14)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(14)?.payment_id, "hold-1");
  // seq 15: after the owner's mid-run set-policy tightening (auto ≤ $25 → ≤ $10, no reset), the
  // same $18 canteen charge that auto-approved at seq 1 now opens a HOLD instead
  assert.equal(bySeq.get(15)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(15)?.reasons, ["guardian_approval_required"]);
  // seq 16: the FIRST live loosening (auto ≤ $10 → ≤ $40, no reset) — the same $18 charge now
  // auto-approves, with the ledger and the chain preserved
  assert.equal(bySeq.get(16)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(16)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(17)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(17)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(18)?.reasons, ["daily_limit_reached"]);
  assert.deepEqual(bySeq.get(19)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 12 log reads 22 receipts (14 Anya + 8 owner) on the AUD share-house pot with the first boundary proofs and the first owner pre-approve-without-hold", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household12), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 22);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 22 }, (_, i) => i + 1));

  const h12 = parseHousehold12Log(text);
  assert.deepEqual(h12.anya.map((r) => r.seq), [1, 2, 3, 5, 6, 7, 8, 9, 10, 14, 17, 19, 21, 22]);
  assert.deepEqual(h12.owner.map((r) => r.seq), [4, 11, 12, 13, 15, 16, 18, 20]);
  assert.equal(h12.anya.length, 14);
  assert.equal(h12.owner.length, 8);
  // seq 15 is an owner self-call whose label starts `owner a-9 …` (not `owner approve`), so the
  // generic parseLabelledReceipts caller split counts it as agent — parseHousehold12Log assigns it
  // to owner by its `owner ` prefix, which is what the artifact uses.

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h12.anya), { ALLOW: 3, HOLD: 5, BLOCK: 6 });
  assert.deepEqual(v(h12.owner), { ALLOW: 5, HOLD: 2, BLOCK: 1 });
  assert.deepEqual(v(all), { ALLOW: 8, HOLD: 7, BLOCK: 7 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // Boundary 1: amount == auto_approve_cents (A$20.00) -> ALLOW; +1 cent -> HOLD.
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(2)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(4)?.caller, "owner");
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approved"]);
  // Open payee list: a never-listed merchant is accepted (no allowed_merchants in the policy),
  // while the blocked list still applies.
  assert.equal(bySeq.get(5)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(5)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["category_not_allowed"]);
  // Boundary 2: amount == hold_limit_cents (A$200.00) -> HOLD; +1 cent -> BLOCK.
  assert.equal(bySeq.get(8)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(8)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(9)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(9)?.reasons, ["amount_above_hold_limit"]);
  // A GBP request against the AUD pot -> currency_mismatch.
  assert.deepEqual(bySeq.get(10)?.reasons, ["currency_mismatch"]);
  assert.equal(bySeq.get(11)?.caller, "owner");
  assert.deepEqual(bySeq.get(11)?.reasons, ["hold_mismatch"]);
  // The owner's approval arrives after the 60 s hold TTL -> refused, hold renewed instead.
  assert.equal(bySeq.get(12)?.caller, "owner");
  assert.equal(bySeq.get(12)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(12)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(bySeq.get(13)?.caller, "owner");
  assert.deepEqual(bySeq.get(13)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["duplicate_payment"]);
  // First owner pre-approve of an UNKNOWN payment (no pending hold): a HOLD is created, not an
  // execution; the next owner call approves it.
  assert.ok(h12.owner.some((r) => r.seq === 15), "seq 15 is an owner self-call (owner pre-approve)");
  assert.equal(bySeq.get(15)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(15)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(16)?.caller, "owner");
  assert.deepEqual(bySeq.get(16)?.reasons, ["guardian_approved"]);
  // No payment_id -> the contract mints hold-1 and returns it.
  assert.equal(bySeq.get(17)?.payment_id, "hold-1");
  assert.equal(bySeq.get(17)?.verdict, "HOLD");
  assert.equal(bySeq.get(18)?.caller, "owner");
  assert.deepEqual(bySeq.get(18)?.reasons, ["guardian_approved"]);
  assert.equal(bySeq.get(18)?.payment_id, "hold-1");
  assert.deepEqual(bySeq.get(19)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(20)?.caller, "owner");
  assert.deepEqual(bySeq.get(20)?.reasons, ["guardian_approved"]);
  // Boundary 3: spent 48,000 + 2,000 == monthly_limit_cents (A$500.00) exactly -> ALLOW; +1 cent -> BLOCK.
  assert.equal(bySeq.get(21)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(21)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(22)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(22)?.reasons, ["monthly_limit_exceeded"]);
});

test("traction: parse household 13 log reads 22 receipts (14 Kiran + 8 owner) on the CAD workshop pot with the first default 86,400 s hold TTL, the first pending-hold invalidation by a hold-limit tightening and the first daily-cap boundary pair", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household13), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 22);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 22 }, (_, i) => i + 1));

  const h13 = parseHousehold13Log(text);
  assert.deepEqual(h13.kiran.map((r) => r.seq), [1, 2, 3, 5, 7, 9, 10, 11, 12, 13, 14, 15, 18, 21]);
  assert.deepEqual(h13.owner.map((r) => r.seq), [4, 6, 8, 16, 17, 19, 20, 22]);
  assert.equal(h13.kiran.length, 14);
  assert.equal(h13.owner.length, 8);
  // seq 19 (`owner o-1 …`) and seq 22 (`owner o-2 …`) do not start with `owner approve`, so the
  // generic parseStep7Log caller split counts them as agent; parseHousehold13Log assigns every
  // `owner ` line to owner, which is what the artifact uses.

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h13.kiran), { ALLOW: 1, HOLD: 5, BLOCK: 8 });
  assert.deepEqual(v(h13.owner), { ALLOW: 4, BLOCK: 4 });
  assert.deepEqual(v(all), { ALLOW: 5, HOLD: 5, BLOCK: 12 });

  // First live exercise of the contract's DEFAULT hold TTL: the policy omits hold_ttl_secs, so the
  // HOLD at seq 2 expires exactly 86,400 s after the receipt's cluster timestamp.
  assert.match(text, /default TTL check: hold\.expires_at \d+ − receipt\.at \d+ = 86400 s \(expected 86400\)/);

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // Boundary 1: amount == auto_approve_cents (C$30.00) -> ALLOW; +1 cent -> HOLD.
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(2)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(4)?.caller, "owner");
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approved"]);
  // Pending hold k-3 is created at seq 5; the owner then tightens hold_limit C$150 -> C$100 with
  // no forget: even the owner's approval is refused amount_above_hold_limit and the hold survives.
  assert.equal(bySeq.get(5)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(5)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(6)?.caller, "owner");
  assert.equal(bySeq.get(6)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(6)?.reasons, ["amount_above_hold_limit"]);
  assert.equal(bySeq.get(7)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(7)?.reasons, ["amount_above_hold_limit"]);
  // After restoring hold_limit C$100 -> C$150 (no forget) the SAME pending hold is approved.
  assert.equal(bySeq.get(8)?.caller, "owner");
  assert.deepEqual(bySeq.get(8)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["duplicate_payment"]);
  assert.deepEqual(bySeq.get(10)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["category_not_allowed"]);
  // A GBP request against the CAD pot -> currency_mismatch.
  assert.deepEqual(bySeq.get(12)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(13)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["amount_above_hold_limit"]);
  // Boundary 2: amount == hold_limit_cents (C$150.00) -> HOLD; the owner's 14,999 approval is a
  // hold_mismatch; the exact 15,000 approval succeeds.
  assert.equal(bySeq.get(15)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(15)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(16)?.caller, "owner");
  assert.deepEqual(bySeq.get(16)?.reasons, ["hold_mismatch"]);
  assert.equal(bySeq.get(17)?.caller, "owner");
  assert.deepEqual(bySeq.get(17)?.reasons, ["guardian_approved"]);
  // A HOLD does not consume a daily slot (day count stays 4) ...
  assert.equal(bySeq.get(18)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(18)?.reasons, ["guardian_approval_required"]);
  // ... the owner's own C$15 payment is the 5th charge and auto-approves ...
  assert.ok(h13.owner.some((r) => r.seq === 19), "seq 19 is an owner self-call (owner o-1 …)");
  assert.equal(bySeq.get(19)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(19)?.reasons, ["auto_approve"]);
  // ... then the daily cap refuses BOTH the owner approval of the pending hold and the next check.
  assert.equal(bySeq.get(20)?.caller, "owner");
  assert.equal(bySeq.get(20)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(20)?.reasons, ["daily_limit_reached"]);
  assert.equal(bySeq.get(21)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(21)?.reasons, ["daily_limit_reached"]);
  // The single-payment ceiling binds the guardian too (and is checked before the daily cap).
  assert.ok(h13.owner.some((r) => r.seq === 22), "seq 22 is an owner self-call (owner o-2 …)");
  assert.equal(bySeq.get(22)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(22)?.reasons, ["amount_above_hold_limit"]);
});

test("traction: parse household 14 log reads 27 receipts (19 Yuki + 8 owner) on the JPY Tokyo allowance — the first policy with NO daily_limit (8 same-day charges ALLOW), six refused invalid policies, the 60 s MIN hold TTL boundary and the exact ¥30,000 monthly-cap boundary", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household14), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 27);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 27 }, (_, i) => i + 1));

  const h14 = parseHousehold14Log(text);
  assert.deepEqual(h14.yuki.map((r) => r.seq), [1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 20, 21, 23, 24, 26]);
  assert.deepEqual(h14.owner.map((r) => r.seq), [4, 5, 13, 14, 19, 22, 25, 27]);
  assert.equal(h14.yuki.length, 19);
  assert.equal(h14.owner.length, 8);
  // The six refused invalid-policy attempts, the no-policy probe and the two HTTP 400 invalid
  // payments carry no receipt, so they are not counted in the 27 receipts.
  assert.equal(all.some((r) => r.payment_id === "pre-1" || r.payment_id === "bad-1" || r.payment_id === "bad-2"), false);
  assert.match(text, /no-policy probe: verdict=BLOCK reasons=\["no_policy"\] receipt=null/);
  assert.match(text, /invalid policy \[auto_approve_cents above hold_limit_cents\] refused: .*invalid policy: auto_approve_cents must not exceed hold_limit_cents/);
  assert.match(text, /invalid policy \[hold_ttl_secs 30 below the 60 s minimum\] refused: .*hold_ttl_secs must be between 60 and 604800/);
  assert.match(text, /invalid policy \[unknown key daily_limits \(deny_unknown_fields\)\] refused: .*not a policy document/);
  assert.match(text, /invalid policy \[daily_limit 0 \(below the 1\.\.1000 range\)\] refused: .*daily_limit must be between 1 and 1000/);
  assert.match(text, /invalid policy \[duplicate category\] refused: .*allowed_categories must not repeat a category/);
  assert.match(text, /invalid policy \[uppercase merchant slug\] refused: .*each merchant must be a lowercase slug/);
  assert.match(text, /invalid payment \[amount_cents 0\] refused: status=400/);
  assert.match(text, /invalid payment \[uppercase merchant slug\] refused: status=400/);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h14.yuki), { ALLOW: 5, HOLD: 6, BLOCK: 8 });
  assert.deepEqual(v(h14.owner), { ALLOW: 5, HOLD: 1, BLOCK: 2 });
  assert.deepEqual(v(all), { ALLOW: 10, HOLD: 7, BLOCK: 10 });

  // First live 60 s MINIMUM hold TTL boundary: expiry and renewal are exactly 60 s.
  assert.match(text, /min hold TTL check: hold\.expires_at \d+ − receipt\.at \d+ = 60 s \(expected 60\)/);
  assert.match(text, /renewed hold TTL check: hold\.expires_at \d+ − receipt\.at \d+ = 60 s \(expected 60\)/);

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.equal(bySeq.get(2)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  // The owner's approval after the 60 s TTL is refused with hold_expired (renewed), then approved.
  assert.ok(h14.owner.some((r) => r.seq === 4), "seq 4 is an owner self-call (expired-hold renewal)");
  assert.equal(bySeq.get(4)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.ok(h14.owner.some((r) => r.seq === 5), "seq 5 is an owner self-call (fresh-window approval)");
  assert.deepEqual(bySeq.get(5)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["duplicate_payment"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(10)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["amount_above_hold_limit"]);
  // Hold line: == ¥10,000 HOLD; a 9,999 approval is a hold_mismatch; the exact 10,000 approves.
  assert.equal(bySeq.get(12)?.verdict, "HOLD");
  assert.equal(bySeq.get(13)?.caller, "owner");
  assert.deepEqual(bySeq.get(13)?.reasons, ["hold_mismatch"]);
  assert.equal(bySeq.get(14)?.caller, "owner");
  assert.deepEqual(bySeq.get(14)?.reasons, ["guardian_approved"]);
  // NO daily_limit: the 4th–8th same-day charges all ALLOW (every earlier policy capped the day).
  for (const seq of [15, 16, 17, 18, 19]) {
    assert.equal(bySeq.get(seq)?.verdict, "ALLOW");
    assert.deepEqual(bySeq.get(seq)?.reasons, ["auto_approve"]);
  }
  assert.ok(h14.owner.some((r) => r.seq === 19), "seq 19 is an owner self-call (owner o-1 …)");
  // No payment_id -> the contract mints hold-1; the agent cannot self-approve; the owner approves.
  assert.equal(bySeq.get(20)?.payment_id, "hold-1");
  assert.equal(bySeq.get(20)?.verdict, "HOLD");
  assert.equal(bySeq.get(21)?.payment_id, "hold-1");
  assert.deepEqual(bySeq.get(21)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(22)?.caller, "owner");
  assert.deepEqual(bySeq.get(22)?.reasons, ["guardian_approved"]);
  // Monthly-cap boundary: remaining 5,499 -> +1 yen BLOCK; == ¥5,499 HOLD then owner-approved;
  // spent == ¥30,000 exactly; +1 yen BLOCK.
  assert.deepEqual(bySeq.get(23)?.reasons, ["monthly_limit_exceeded"]);
  assert.equal(bySeq.get(24)?.verdict, "HOLD");
  assert.equal(bySeq.get(25)?.caller, "owner");
  assert.deepEqual(bySeq.get(25)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(26)?.reasons, ["monthly_limit_exceeded"]);
  assert.ok(h14.owner.some((r) => r.seq === 27), "seq 27 is an owner self-call (owner o-2 …)");
  assert.equal(bySeq.get(27)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(27)?.reasons, ["amount_above_hold_limit"]);
  // The JPY policy has NO daily_limit key; the status line returned by the contract confirms it.
  assert.match(text, /status\.policy \(JSON — no daily_limit key\): \{[^}]*"hold_ttl_secs":60[^}]*\}/);
  assert.equal(/"daily_limit"/.test(text.split("status.policy (JSON")[1]?.split("\n")[0] ?? ""), false);
});

test("traction: parse household 15 log reads 23 receipts (15 Wei + 8 owner) on the SGD approval-only policy — auto_approve_cents 0 leaves the auto band empty (0 agent ALLOWs), the guardian's own payment is held, exact S$300 monthly-cap boundary", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household15), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 23);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 23 }, (_, i) => i + 1));

  const h15 = parseHousehold15Log(text);
  assert.deepEqual(h15.wei.map((r) => r.seq), [1, 2, 4, 5, 7, 10, 11, 12, 13, 14, 15, 16, 20, 21, 23]);
  assert.deepEqual(h15.owner.map((r) => r.seq), [3, 6, 8, 9, 17, 18, 19, 22]);
  assert.equal(h15.wei.length, 15);
  assert.equal(h15.owner.length, 8);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  // APPROVAL-ONLY: no agent receipt in the run is an ALLOW; every ALLOW is an owner approval.
  assert.deepEqual(v(h15.wei), { HOLD: 7, BLOCK: 8 });
  assert.deepEqual(v(h15.owner), { ALLOW: 6, BLOCK: 1, HOLD: 1 });
  assert.deepEqual(v(all), { ALLOW: 6, HOLD: 8, BLOCK: 9 });
  assert.match(text, /agent ALLOW receipts: 0 \(approval-only policy: expected 0 — every ALLOW is an owner approval\)/);

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // w-1 S$1.00: the auto band is empty (auto_approve_cents 0) -> HOLD, not an auto ALLOW.
  assert.equal(bySeq.get(1)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(1)?.reasons, ["guardian_approval_required"]);
  assert.deepEqual(bySeq.get(2)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(3)?.caller, "owner");
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["duplicate_payment"]);
  // The smallest valid payment (S$0.01) is still held.
  assert.equal(bySeq.get(5)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(6)?.reasons, ["guardian_approved"]);
  // Hold line: == S$200 HOLD; a 19,999 approval is a hold_mismatch; the exact 20,000 approves.
  assert.equal(bySeq.get(7)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(8)?.reasons, ["hold_mismatch"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(10)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(12)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(13)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["amount_above_hold_limit"]);
  // No payment_id -> minted hold-1; the agent cannot self-approve; the owner approves.
  assert.equal(bySeq.get(15)?.payment_id, "hold-1");
  assert.equal(bySeq.get(15)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(16)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(bySeq.get(17)?.caller, "owner");
  assert.deepEqual(bySeq.get(17)?.reasons, ["guardian_approved"]);
  // FIRST live proof the guardian's own payment is held with an empty auto band: owner o-1 HOLD, then ALLOW.
  assert.ok(h15.owner.some((r) => r.seq === 18), "seq 18 is an owner self-call (owner o-1 …)");
  assert.equal(bySeq.get(18)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(18)?.reasons, ["guardian_approval_required"]);
  assert.ok(h15.owner.some((r) => r.seq === 19), "seq 19 is an owner self-call (owner o-1 … guardian_approved)");
  assert.deepEqual(bySeq.get(19)?.reasons, ["guardian_approved"]);
  // Monthly-cap boundary: remaining 3,899 -> +1 cent BLOCK; == S$38.99 HOLD -> owner-approved -> spent S$300.00; +1 cent BLOCK.
  assert.match(text, /status mid-run: spent=26101 txn_count=5 day_txn_count=5 monthly_remaining=3899 chain\.seq=19/);
  assert.deepEqual(bySeq.get(20)?.reasons, ["monthly_limit_exceeded"]);
  assert.equal(bySeq.get(21)?.verdict, "HOLD");
  assert.equal(bySeq.get(22)?.caller, "owner");
  assert.deepEqual(bySeq.get(22)?.reasons, ["guardian_approved"]);
  assert.deepEqual(bySeq.get(23)?.reasons, ["monthly_limit_exceeded"]);
  // auto_approve_cents 0 survives in the status policy; spent is exactly S$300.00.
  assert.match(text, /status\.policy \(JSON — approval-only auto_approve_cents 0\): \{[^{}]*"auto_approve_cents":0[^{}]*\}/);
  assert.match(text, /"spent_cents":30000/);
});

test("traction: parse household 16 log reads 15 receipts (14 Marco + 1 owner) on the CHF policy — auto == hold == CHF 50.00 leaves the hold band EMPTY (0 HOLD receipts), deny list wins over allow list, CHF 100.00 monthly-cap boundary", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household16), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 15);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 15 }, (_, i) => i + 1));

  const h16 = parseHousehold16Log(text);
  assert.deepEqual(h16.marco.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(h16.owner.map((r) => r.seq), [15]);
  assert.equal(h16.marco.length, 14);
  assert.equal(h16.owner.length, 1);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  // EMPTY HOLD BAND: not one HOLD receipt in the whole run.
  assert.deepEqual(v(h16.marco), { ALLOW: 4, BLOCK: 10 });
  assert.deepEqual(v(h16.owner), { BLOCK: 1 });
  assert.deepEqual(v(all), { ALLOW: 4, BLOCK: 11 });
  assert.equal(all.filter((r) => r.verdict === "HOLD").length, 0);
  assert.match(text, /HOLD receipts: 0 \(empty hold band policy: expected 0 — auto == hold, no amount can be held\)/);

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // m-1 CHF 50.00 == auto == hold line -> ALLOW auto_approve (the boundary amount is in the auto band).
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(2)?.reasons, ["duplicate_payment"]);
  // One rappen over the collapsed line -> straight BLOCK amount_above_hold_limit, NOT a HOLD.
  assert.equal(bySeq.get(3)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(3)?.reasons, ["amount_above_hold_limit"]);
  // An agent's claimed approval cannot bypass the ceiling.
  assert.deepEqual(bySeq.get(4)?.reasons, ["amount_above_hold_limit"]);
  // CHF 0.01 auto-approves (mirror of household 15, where S$0.01 was held).
  assert.equal(bySeq.get(5)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(5)?.reasons, ["auto_approve"]);
  // guardian_approved is ignored in the auto band — still ALLOW auto_approve.
  assert.equal(bySeq.get(6)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(6)?.reasons, ["auto_approve"]);
  // FIRST live deny-wins-over-allow proof: manor is on BOTH lists -> merchant_blocked.
  assert.deepEqual(bySeq.get(7)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["category_not_allowed"]);
  assert.deepEqual(bySeq.get(10)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["merchant_not_allowed"]);
  // Monthly-cap boundary: remaining 3,500 -> +1 rappen BLOCK; == 3,500 ALLOW -> spent CHF 100.00; +1 rappen BLOCK.
  assert.match(text, /status mid-run: spent=6500 txn_count=3 day_txn_count=3 monthly_remaining=3500 chain\.seq=11/);
  assert.deepEqual(bySeq.get(12)?.reasons, ["monthly_limit_exceeded"]);
  assert.equal(bySeq.get(13)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(13)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["monthly_limit_exceeded"]);
  // The guardian's own payment obeys the exhausted pot.
  assert.ok(h16.owner.some((r) => r.seq === 15), "seq 15 is an owner self-call (owner o-1 …)");
  assert.equal(bySeq.get(15)?.verdict, "BLOCK");
  assert.deepEqual(bySeq.get(15)?.reasons, ["monthly_limit_exceeded"]);
  // The 7-day MAX hold TTL boundary at set-policy: 604,801 refused, 604,800 stored.
  assert.match(text, /invalid policy \[hold_ttl_secs 604801 above the 604800 s \(7-day\) maximum\] refused: .*hold_ttl_secs must be between 60 and 604800/);
  assert.match(text, /invalid payment \[amount_cents 0\] refused: status=400/);
  assert.match(text, /status\.policy \(JSON — auto_approve_cents == hold_limit_cents == 5000: EMPTY HOLD BAND; hold_ttl_secs 604800 = the 7-day MAX\): \{[^{}]*"auto_approve_cents":5000[^{}]*"hold_limit_cents":5000[^{}]*"hold_ttl_secs":604800/);
  assert.match(text, /"spent_cents":10000/);
});

test("traction: parse household 17 log reads 16 receipts (14 Aisha + 2 owner) on the AED policy — hold == monthly (tightest legal pot), auto-band ALLOW clears a pending hold after the auto-line loosening, exact remaining-room boundary", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household17), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 16);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 16 }, (_, i) => i + 1));

  const h17 = parseHousehold17Log(text);
  assert.deepEqual(h17.aisha.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(h17.owner.map((r) => r.seq), [9, 16]);
  assert.equal(h17.aisha.length, 14);
  assert.equal(h17.owner.length, 2);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h17.aisha), { ALLOW: 2, HOLD: 3, BLOCK: 9 });
  assert.deepEqual(v(h17.owner), { ALLOW: 1, BLOCK: 1 });
  assert.deepEqual(v(all), { ALLOW: 3, HOLD: 3, BLOCK: 10 });

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // a-1 AED 100.00 == auto -> ALLOW auto_approve; replay duplicate.
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(2)?.reasons, ["duplicate_payment"]);
  // a-2 AED 100.01 (1 fils over auto) -> HOLD with a 300 s TTL.
  assert.equal(bySeq.get(3)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(3)?.reasons, ["guardian_approval_required"]);
  assert.match(text, /a-2 hold expires_at − receipt\.at = 300 s \(expected 300\)/);
  // A delegated caller cannot self-approve a live hold.
  assert.deepEqual(bySeq.get(4)?.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  // FIRST live auto-band ALLOW that clears a pending hold: after the owner loosens auto 10,000 → 15,000
  // (no forget), the SAME a-2 payment is now in the auto band -> ALLOW auto_approve; replay duplicate.
  assert.equal(bySeq.get(5)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(5)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(5)?.payment_id, "a-2");
  assert.deepEqual(bySeq.get(6)?.reasons, ["duplicate_payment"]);
  assert.match(text, /== mid-run set-policy loosening: auto 10000 → 15000 \(AED 150\.00\), NO forget/);
  assert.match(text, /status mid-run: spent=20001 txn_count=2 day_txn_count=2 monthly_remaining=29999 chain\.seq=6 auto=15000/);
  // Tightest legal pot: hold == monthly == 50000. A hold-band 30,000 one fils over the remaining
  // 29,999 is a BLOCK monthly_limit_exceeded (not a HOLD); the exact 29,999 HOLDs and is approved.
  assert.deepEqual(bySeq.get(7)?.reasons, ["monthly_limit_exceeded"]);
  assert.equal(bySeq.get(8)?.verdict, "HOLD");
  assert.deepEqual(bySeq.get(8)?.reasons, ["guardian_approval_required"]);
  assert.equal(bySeq.get(9)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(9)?.reasons, ["guardian_approved"]);
  // Ceiling evaluated before the empty pot; pot empty -> even AED 0.01 BLOCKs.
  assert.deepEqual(bySeq.get(10)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(11)?.reasons, ["monthly_limit_exceeded"]);
  // The validator floor of the tightest pot shape: monthly 49999 (hold − 1) refused at set-policy.
  assert.match(text, /invalid policy \[monthly_limit_cents 49999 below hold_limit_cents 50000\] refused: .*monthly_limit_cents must be at least hold_limit_cents/);
  // Rounding out the rule set on a tenth currency.
  assert.deepEqual(bySeq.get(12)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(13)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(14)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(15)?.reasons, ["category_not_allowed"]);
  // The guardian's own payment obeys the exhausted pot.
  assert.ok(h17.owner.some((r) => r.seq === 16), "seq 16 is an owner self-call (owner o-1 …)");
  assert.deepEqual(bySeq.get(16)?.reasons, ["monthly_limit_exceeded"]);
  // Status: hold_limit_cents == monthly_limit_cents == 50000 (tightest legal pot), auto 15000 after
  // the loosening, hold_ttl_secs 300, pot spent to zero.
  assert.match(text, /status\.policy \(JSON — hold_limit_cents == monthly_limit_cents == 50000: the TIGHTEST legal pot; auto_approve_cents 15000 after the mid-run loosening; hold_ttl_secs 300\): \{[^{}]*"auto_approve_cents":15000[^{}]*"hold_limit_cents":50000[^{}]*"hold_ttl_secs":300[^{}]*"monthly_limit_cents":50000/);
  assert.match(text, /"spent_cents":50000/);
  assert.match(text, /HOUSEHOLD17: ALL OK/);
});

test("traction: parse household 18 log reads 14 receipts (12 Tama + 2 owner) on the NZD policy — ONE-PAYMENT POT (auto == hold == monthly), daily_limit 1, monthly-limit raise + daily loosening with no forget", () => {
  const text = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.household18), "utf8");
  const all = parseStep7Log(text);
  assert.equal(all.length, 14);
  assert.deepEqual(all.map((r) => r.seq), Array.from({ length: 14 }, (_, i) => i + 1));

  const h18 = parseHousehold18Log(text);
  assert.deepEqual(h18.tama.map((r) => r.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13]);
  assert.deepEqual(h18.owner.map((r) => r.seq), [10, 14]);
  assert.equal(h18.tama.length, 12);
  assert.equal(h18.owner.length, 2);

  const v = (list: { verdict: string }[]) =>
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.verdict] = (acc[r.verdict] ?? 0) + 1;
      return acc;
    }, {});
  assert.deepEqual(v(h18.tama), { ALLOW: 2, BLOCK: 10 });
  assert.deepEqual(v(h18.owner), { BLOCK: 2 });
  assert.deepEqual(v(all), { ALLOW: 2, BLOCK: 12 }, "ZERO HOLD receipts: the hold band is empty (auto == hold)");

  const bySeq = new Map(all.map((r) => [r.seq, r]));
  // t-1 NZ$20.00 == auto == hold == monthly -> ALLOW auto_approve: the ONE-PAYMENT POT is spent.
  assert.equal(bySeq.get(1)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(1)?.reasons, ["auto_approve"]);
  // Duplicate is evaluated BEFORE the exhausted monthly/daily caps.
  assert.deepEqual(bySeq.get(2)?.reasons, ["duplicate_payment"]);
  // Pot full AND day 1/1 used: monthly_limit_exceeded wins over daily_limit_reached.
  assert.deepEqual(bySeq.get(3)?.reasons, ["monthly_limit_exceeded"]);
  assert.deepEqual(bySeq.get(4)?.reasons, ["monthly_limit_exceeded"]);
  // Ceiling before pot on 2,001; rounding out the rule set on an eleventh currency.
  assert.deepEqual(bySeq.get(5)?.reasons, ["amount_above_hold_limit"]);
  assert.deepEqual(bySeq.get(6)?.reasons, ["currency_mismatch"]);
  assert.deepEqual(bySeq.get(7)?.reasons, ["merchant_not_allowed"]);
  assert.deepEqual(bySeq.get(8)?.reasons, ["merchant_blocked"]);
  assert.deepEqual(bySeq.get(9)?.reasons, ["category_not_allowed"]);
  // The guardian's own payment obeys the spent pot.
  assert.ok(h18.owner.some((r) => r.seq === 10), "seq 10 is an owner self-call (owner o-1 …)");
  assert.deepEqual(bySeq.get(10)?.reasons, ["monthly_limit_exceeded"]);
  // The validator rejects daily_limit 1001 (above the 1..1000 range); nothing stored.
  assert.match(text, /invalid policy \[daily_limit 1001 above the 1\.\.1000 range\] refused: .*daily_limit must be between 1 and 1000/);
  // Mid-run monthly raise 2000 → 4000 with no forget: spent stays 2000, room 0 → 2000, day still 1/1.
  assert.match(text, /== mid-run set-policy monthly-limit raise: 2000 → 4000 \(NZ\$20 → NZ\$40\), NO forget/);
  assert.match(text, /status after t-1\.\.t-8 \+ o-1: spent=2000 txn_count=1 day_txn_count=1 monthly_remaining=0 chain\.seq=10 daily_limit=1/);
  assert.match(text, /status after raise: spent=2000 monthly_remaining=2000 txn_count=1 chain\.seq=10 monthly_limit=4000 daily_limit=1/);
  // Room remains but the day is used up → daily_limit_reached (FIRST live daily_limit 1 cap).
  assert.deepEqual(bySeq.get(11)?.reasons, ["daily_limit_reached"]);
  // Daily loosening 1 → 2, no forget: the same NZ$20.00 auto-approves and fills the raised pot exactly.
  assert.match(text, /== mid-run set-policy daily loosening: daily_limit 1 → 2, NO forget/);
  assert.equal(bySeq.get(12)?.verdict, "ALLOW");
  assert.deepEqual(bySeq.get(12)?.reasons, ["auto_approve"]);
  assert.deepEqual(bySeq.get(13)?.reasons, ["monthly_limit_exceeded"]);
  assert.ok(h18.owner.some((r) => r.seq === 14), "seq 14 is an owner self-call (owner o-2 …)");
  assert.deepEqual(bySeq.get(14)?.reasons, ["monthly_limit_exceeded"]);
  // Status: auto == hold == 2000 (empty hold band), monthly 4000 after the raise, daily_limit 2 after
  // the loosening, pot spent to zero.
  assert.match(text, /status\.policy \(JSON — auto == hold == 2000, monthly 4000 after the raise, daily_limit 2 after the loosening\): \{[^{}]*"auto_approve_cents":2000[^{}]*"daily_limit":2[^{}]*"hold_limit_cents":2000[^{}]*"monthly_limit_cents":4000/);
  assert.match(text, /"spent_cents":4000/);
  assert.match(text, /HOUSEHOLD18: ALL OK/);
});

test("traction: recorded credit figures add up and match STEP7_CONTRACT.md", () => {
  assert.equal(240 * RECORDED_CREDITS.per_delegated_check, RECORDED_CREDITS.agent_delegated);
  assert.equal(
    Math.round((RECORDED_CREDITS.agent_delegated + RECORDED_CREDITS.owner_self_calls) * 100) / 100,
    RECORDED_CREDITS.total_consumed,
  );
  assert.equal(
    Math.round((RECORDED_CREDITS.total_consumed - RECORDED_CREDITS.agent_delegated) * 100) / 100,
    RECORDED_CREDITS.owner_self_calls,
  );

  const step7 = fs.readFileSync(path.join(repoRoot, "STEP7_CONTRACT.md"), "utf8");
  assert.match(step7, /6,852\.01/);
  assert.match(step7, /300 credits each/);
  assert.match(step7, /90\.13/);
  const step10 = fs.readFileSync(path.join(repoRoot, "STEP10_HOUSEHOLD2.md"), "utf8");
  assert.match(step10, /8,352\.01/);
  assert.match(step10, /1,500/);
  const step12 = fs.readFileSync(path.join(repoRoot, "STEP12_HOUSEHOLD3.md"), "utf8");
  assert.match(step12, /11,052\.01/);
  assert.match(step12, /2,700/);
  const step13 = fs.readFileSync(path.join(repoRoot, "STEP13_HOUSEHOLD4.md"), "utf8");
  assert.match(step13, /14,352\.01/);
  assert.match(step13, /3,300/);
  const step14 = fs.readFileSync(path.join(repoRoot, "STEP14_HOUSEHOLD5.md"), "utf8");
  assert.match(step14, /17,952\.01/);
  assert.match(step14, /3,600/);
  const step15 = fs.readFileSync(path.join(repoRoot, "STEP15_HOUSEHOLD6.md"), "utf8");
  assert.match(step15, /22,152\.01/);
  assert.match(step15, /4,200/);
  const step16 = fs.readFileSync(path.join(repoRoot, "STEP16_HOUSEHOLD7.md"), "utf8");
  assert.match(step16, /26,952\.01/);
  assert.match(step16, /4,800/);
  const step17 = fs.readFileSync(path.join(repoRoot, "STEP17_HOUSEHOLD8.md"), "utf8");
  assert.match(step17, /30,852\.01/);
  assert.match(step17, /3,900/);
  const step18 = fs.readFileSync(path.join(repoRoot, "STEP18_HOUSEHOLD9.md"), "utf8");
  assert.match(step18, /35,052\.01/);
  assert.match(step18, /4,200/);
  const step19 = fs.readFileSync(path.join(repoRoot, "STEP19_HOUSEHOLD10.md"), "utf8");
  assert.match(step19, /39,552\.01/);
  assert.match(step19, /4,500/);
  const step20 = fs.readFileSync(path.join(repoRoot, "STEP20_HOUSEHOLD11.md"), "utf8");
  assert.match(step20, /44,352\.01/);
  assert.match(step20, /4,800/);
  const step21 = fs.readFileSync(path.join(repoRoot, "STEP21_HOUSEHOLD12.md"), "utf8");
  assert.match(step21, /48,552\.01/);
  assert.match(step21, /4,200/);
  const step22 = fs.readFileSync(path.join(repoRoot, "STEP22_HOUSEHOLD13.md"), "utf8");
  assert.match(step22, /52,752\.01/);
  assert.match(step22, /4,200/);
  const step23 = fs.readFileSync(path.join(repoRoot, "STEP23_HOUSEHOLD14.md"), "utf8");
  assert.match(step23, /58,452\.01/);
  assert.match(step23, /5,700/);
  const step24 = fs.readFileSync(path.join(repoRoot, "STEP24_HOUSEHOLD15.md"), "utf8");
  assert.match(step24, /62,952\.01/);
  assert.match(step24, /4,500/);
  const step25 = fs.readFileSync(path.join(repoRoot, "STEP25_HOUSEHOLD16.md"), "utf8");
  assert.match(step25, /67,152\.01/);
  assert.match(step25, /4,200/);
  const step26 = fs.readFileSync(path.join(repoRoot, "STEP26_HOUSEHOLD17.md"), "utf8");
  assert.match(step26, /71,352\.01/);
  assert.match(step26, /4,200/);
  const step27 = fs.readFileSync(path.join(repoRoot, "STEP27_HOUSEHOLD18.md"), "utf8");
  assert.match(step27, /74,952\.01/);
  assert.match(step27, /3,600/);

  const onboarding = fs.readFileSync(path.join(repoRoot, "ONBOARDING.md"), "utf8");
  const recordedDocs = [onboarding, step10, step12, step13, step14, step15, step16, step17, step18, step19, step20, step21, step22, step23, step24, step25, step26, step27];
  for (const id of Object.values(RECORDED_IDENTITIES)) {
    assert.ok(recordedDocs.some((d) => d.includes(id.did)), `docs should record ${id.did}`);
  }
  const log = fs.readFileSync(path.join(repoRoot, TRACTION_SOURCE.log), "utf8");
  assert.match(log, /bc0a854f0b0d132e/);
});

test("traction: model derives unique DIDs × checks × credits from the artifacts", () => {
  const model = buildTractionModel(repoRoot, { now: T0 });
  assert.equal(model.generated_at, T0);
  assert.equal(model.product, "Pause — Kavach Family Vault");
  assert.deepEqual(model.receipts, { total: 300, agent: 240, owner: 60, allow: 87, hold: 71, block: 142 });
  assert.equal(model.credits.total_consumed, 74952.01);
  assert.equal(model.credits.agent_delegated, 72000);
  assert.equal(model.credits.owner_self_calls, 2952.01);
  assert.match(model.credits.derivation, /240 × 300/);
  assert.match(model.credits.derivation, /13 household 1 \+ 5 household 2 \+ 9 household 3 \+ 11 household 4 \+ 12 household 5 \+ 14 household 6/);
  assert.match(model.credits.derivation, /two agents, one shared vault: 8 Mum \+ 6 Dad/);
  assert.match(model.credits.derivation, /16 household 7 \(two agents, one care pot: 9 Nani \+ 7 Carer\)/);
  assert.match(model.credits.derivation, /13 household 8 \(one agent, renovation pot: 13 Builder\)/);
  assert.match(model.credits.derivation, /14 household 9 \(one agent, INR pension pot: 14 Papa\)/);
  assert.match(model.credits.derivation, /15 household 10 \(one agent, EUR travel pot: 15 Léa\)/);
  assert.match(model.credits.derivation, /16 household 11 \(one agent, USD campus pot: 16 Sam\)/);
  assert.match(model.credits.derivation, /14 household 12 \(one agent, AUD share-house pot: 14 Anya\)/);
  assert.match(model.credits.derivation, /14 household 13 \(one agent, CAD workshop pot: 14 Kiran\)/);
  assert.match(model.credits.derivation, /19 household 14 \(one agent, JPY Tokyo allowance: 19 Yuki\)/);
  assert.match(model.credits.derivation, /15 household 15 \(one agent, SGD approval-only Singapore allowance: 15 Wei\)/);
  assert.match(model.credits.derivation, /14 household 16 \(one agent, CHF Zurich apprenticeship pot, empty hold band: 14 Marco\)/);
  assert.match(model.credits.derivation, /14 household 17 \(one agent, AED Dubai study pot, tightest pot shape hold == monthly: 14 Aisha\)/);
  assert.match(model.credits.derivation, /12 household 18 \(one agent, NZD Auckland flat pot, first ONE-PAYMENT POT auto == hold == monthly: 12 Tama\)/);
  assert.match(model.credits.derivation, /9,992,699\.49 → 9,989,747\.48/);

  assert.equal(model.unique_dids.active, 21);
  assert.equal(model.unique_dids.provisioned, 22);
  assert.equal(model.unique_dids.user_onboarded, 0);
  assert.equal(model.unique_dids.user_funded_credits, 0);

  const agentRow = model.rows.find((r) => r.kind === "agent");
  assert.ok(agentRow);
  assert.equal(agentRow.checks, 13);
  assert.deepEqual([agentRow.allow, agentRow.hold, agentRow.block], [2, 5, 6]);
  assert.equal(agentRow.credits, 3900);
  assert.equal(agentRow.status, "live");

  const agent2Row = model.rows.find((r) => r.kind === "agent2");
  assert.ok(agent2Row);
  assert.equal(agent2Row.checks, 5);
  assert.deepEqual([agent2Row.allow, agent2Row.hold, agent2Row.block], [1, 2, 2]);
  assert.equal(agent2Row.credits, 1500);
  assert.equal(agent2Row.status, "live");

  const agent3Row = model.rows.find((r) => r.kind === "agent3");
  assert.ok(agent3Row);
  assert.equal(agent3Row.did, RECORDED_IDENTITIES.agent3.did);
  assert.equal(agent3Row.checks, 9);
  assert.deepEqual([agent3Row.allow, agent3Row.hold, agent3Row.block], [3, 2, 4]);
  assert.equal(agent3Row.credits, 2700);
  assert.equal(agent3Row.status, "live");
  assert.match(agent3Row.note, /category_not_allowed/);
  assert.match(agent3Row.note, /daily_limit_reached/);

  const agent4Row = model.rows.find((r) => r.kind === "agent4");
  assert.ok(agent4Row);
  assert.equal(agent4Row.did, RECORDED_IDENTITIES.agent4.did);
  assert.equal(agent4Row.checks, 11);
  assert.deepEqual([agent4Row.allow, agent4Row.hold, agent4Row.block], [3, 3, 5]);
  assert.equal(agent4Row.credits, 3300);
  assert.equal(agent4Row.status, "live");
  assert.match(agent4Row.note, /hold_mismatch/);
  assert.match(agent4Row.note, /merchant_not_allowed/);
  assert.match(agent4Row.note, /currency_mismatch/);
  assert.match(agent4Row.note, /hold_expired/);

  const agent5Row = model.rows.find((r) => r.kind === "agent5");
  assert.ok(agent5Row);
  assert.equal(agent5Row.did, RECORDED_IDENTITIES.agent5.did);
  assert.equal(agent5Row.checks, 12);
  assert.deepEqual([agent5Row.allow, agent5Row.hold, agent5Row.block], [4, 2, 6]);
  assert.equal(agent5Row.credits, 3600);
  assert.equal(agent5Row.status, "live");
  assert.match(agent5Row.note, /gift-cards/);
  assert.match(agent5Row.note, /merchant_not_allowed/);
  assert.match(agent5Row.note, /category_not_allowed/);
  assert.match(agent5Row.note, /amount_above_hold_limit/);
  assert.match(agent5Row.note, /daily_limit_reached/);

  const agent6Row = model.rows.find((r) => r.kind === "agent6");
  assert.ok(agent6Row);
  assert.equal(agent6Row.did, RECORDED_IDENTITIES.agent6.did);
  assert.equal(agent6Row.checks, 8);
  assert.deepEqual([agent6Row.allow, agent6Row.hold, agent6Row.block], [4, 1, 3]);
  assert.equal(agent6Row.credits, 2400);
  assert.equal(agent6Row.status, "live");
  assert.match(agent6Row.role, /shares one policy \+ one ledger with Kavach Guard — Dad/);
  assert.match(agent6Row.note, /duplicate_payment/);
  assert.match(agent6Row.note, /amount_above_hold_limit/);
  assert.match(agent6Row.note, /monthly_limit_exceeded/);

  const agent7Row = model.rows.find((r) => r.kind === "agent7");
  assert.ok(agent7Row);
  assert.equal(agent7Row.did, RECORDED_IDENTITIES.agent7.did);
  assert.equal(agent7Row.checks, 6);
  assert.deepEqual([agent7Row.allow, agent7Row.hold, agent7Row.block], [3, 1, 2]);
  assert.equal(agent7Row.credits, 1800);
  assert.equal(agent7Row.status, "live");
  assert.match(agent7Row.role, /shares one policy \+ one ledger with Kavach Guard — Mum/);
  assert.match(agent7Row.note, /approval_requires_owner/);
  assert.match(agent7Row.note, /merchant_blocked \(bet365\)/);
  assert.match(agent7Row.note, /daily_limit_reached/);

  const agent8Row = model.rows.find((r) => r.kind === "agent8");
  assert.ok(agent8Row);
  assert.equal(agent8Row.did, RECORDED_IDENTITIES.agent8.did);
  assert.equal(agent8Row.checks, 9);
  assert.deepEqual([agent8Row.allow, agent8Row.hold, agent8Row.block], [2, 3, 4]);
  assert.equal(agent8Row.credits, 2700);
  assert.equal(agent8Row.status, "live");
  assert.match(agent8Row.role, /shares one care policy \+ one ledger with Kavach Guard — Carer/);
  assert.match(agent8Row.note, /MINTED hold id/);
  assert.match(agent8Row.note, /hold_expired/);
  assert.match(agent8Row.note, /monthly_limit_exceeded/);

  const agent9Row = model.rows.find((r) => r.kind === "agent9");
  assert.ok(agent9Row);
  assert.equal(agent9Row.did, RECORDED_IDENTITIES.agent9.did);
  assert.equal(agent9Row.checks, 7);
  assert.deepEqual([agent9Row.allow, agent9Row.hold, agent9Row.block], [2, 1, 4]);
  assert.equal(agent9Row.credits, 2100);
  assert.equal(agent9Row.status, "live");
  assert.match(agent9Row.role, /shares one care policy \+ one ledger with Kavach Guard — Nani/);
  assert.match(agent9Row.note, /hold-1/);
  assert.match(agent9Row.note, /hold_mismatch/);
  assert.match(agent9Row.note, /merchant_blocked/);
  assert.match(agent9Row.note, /daily_limit_reached/);

  const agent10Row = model.rows.find((r) => r.kind === "agent10");
  assert.ok(agent10Row);
  assert.equal(agent10Row.did, RECORDED_IDENTITIES.agent10.did);
  assert.equal(agent10Row.checks, 13);
  assert.deepEqual([agent10Row.allow, agent10Row.hold, agent10Row.block], [1, 4, 8]);
  assert.equal(agent10Row.credits, 3900);
  assert.equal(agent10Row.status, "live");
  assert.match(agent10Row.role, /renovation pot/);
  assert.match(agent10Row.note, /EXPIRED hold cannot be approved/);
  assert.match(agent10Row.note, /hold-1/);
  assert.match(agent10Row.note, /daily_limit_reached/);
  assert.match(agent10Row.note, /monthly_limit_exceeded/);

  const ownerRow = model.rows.find((r) => r.kind === "owner");
  assert.ok(ownerRow);
  assert.equal(ownerRow.checks, 60);
  assert.deepEqual([ownerRow.allow, ownerRow.hold, ownerRow.block], [40, 8, 12]);
  assert.equal(ownerRow.credits, 2952.01);
  assert.match(ownerRow.note, /household 6 shared-vault approval/);
  assert.match(ownerRow.note, /household 7 care-pot approvals/);
  assert.match(ownerRow.note, /household 8 renovation-pot approvals incl\. one refused after hold TTL/);
  assert.match(ownerRow.note, /household 9 pension-pot approvals incl\. one refused after hold TTL/);
  assert.match(ownerRow.note, /household 10 travel-pot approvals incl\. one refused after hold TTL/);
  assert.match(ownerRow.note, /household 11 campus-pot approvals incl\. one refused after hold TTL/);
  assert.match(ownerRow.note, /household 12 share-house-pot approvals incl\. one refused after hold TTL and the first owner pre-approve of an unknown payment: HOLD created, not executed/);
  assert.match(ownerRow.note, /household 13 workshop-pot approvals incl\. one blocked by a tightened hold limit and one blocked by the full daily cap/);
  assert.match(ownerRow.note, /household 14 Tokyo-allowance approvals incl\. the 60 s expired-hold renewal/);
  assert.match(ownerRow.note, /household 15 approval-only approvals — every ALLOW in the run is an owner approval/);
  assert.match(ownerRow.note, /household 16: the guardian's own o-1 payment refused by the exhausted CHF 100\.00 pot/);
  assert.match(ownerRow.note, /household 17: the owner's a-3 approval that spends the tightest AED 500\.00 pot to exactly zero/);
  assert.match(ownerRow.note, /household 18: the guardian's own o-1 and o-2 payments refused by the spent NZ\$20\.00 one-payment pot/);

  const agent11Row = model.rows.find((r) => r.kind === "agent11");
  assert.ok(agent11Row);
  assert.equal(agent11Row.did, RECORDED_IDENTITIES.agent11.did);
  assert.equal(agent11Row.checks, 14);
  assert.deepEqual([agent11Row.allow, agent11Row.hold, agent11Row.block], [1, 4, 9]);
  assert.equal(agent11Row.credits, 4200);
  assert.equal(agent11Row.status, "live");
  assert.match(agent11Row.role, /INR pension pot/);
  assert.match(agent11Row.note, /currency_mismatch/);
  assert.match(agent11Row.note, /hold-1/);
  assert.match(agent11Row.note, /daily_limit_reached/);
  assert.match(agent11Row.note, /monthly_limit_exceeded/);

  const agent12Row = model.rows.find((r) => r.kind === "agent12");
  assert.ok(agent12Row);
  assert.equal(agent12Row.did, RECORDED_IDENTITIES.agent12.did);
  assert.equal(agent12Row.checks, 15);
  assert.deepEqual([agent12Row.allow, agent12Row.hold, agent12Row.block], [1, 5, 9]);
  assert.equal(agent12Row.credits, 4500);
  assert.equal(agent12Row.status, "live");
  assert.match(agent12Row.role, /EUR travel pot/);
  assert.match(agent12Row.note, /currency_mismatch/);
  assert.match(agent12Row.note, /set-policy tightening/);
  assert.match(agent12Row.note, /hold-1/);
  assert.match(agent12Row.note, /daily_limit_reached/);
  assert.match(agent12Row.note, /monthly_limit_exceeded/);

  const agent13Row = model.rows.find((r) => r.kind === "agent13");
  assert.ok(agent13Row);
  assert.equal(agent13Row.did, RECORDED_IDENTITIES.agent13.did);
  assert.equal(agent13Row.checks, 16);
  assert.deepEqual([agent13Row.allow, agent13Row.hold, agent13Row.block], [3, 4, 9]);
  assert.equal(agent13Row.credits, 4800);
  assert.equal(agent13Row.status, "live");
  assert.match(agent13Row.role, /USD campus pot/);
  assert.match(agent13Row.note, /currency_mismatch/);
  assert.match(agent13Row.note, /set-policy LOOSENING/);
  assert.match(agent13Row.note, /hold-1/);
  assert.match(agent13Row.note, /daily_limit_reached/);
  assert.match(agent13Row.note, /monthly_limit_exceeded/);

  const agent14Row = model.rows.find((r) => r.kind === "agent14");
  assert.ok(agent14Row);
  assert.equal(agent14Row.did, RECORDED_IDENTITIES.agent14.did);
  assert.equal(agent14Row.checks, 14);
  assert.deepEqual([agent14Row.allow, agent14Row.hold, agent14Row.block], [3, 5, 6]);
  assert.equal(agent14Row.credits, 4200);
  assert.equal(agent14Row.status, "live");
  assert.match(agent14Row.role, /first AUD household/);
  assert.match(agent14Row.role, /share-house pot/);
  assert.match(agent14Row.role, /NO merchant allowlist/);
  assert.match(agent14Row.note, /boundary proofs/);
  assert.match(agent14Row.note, /pre-approve with NO pending hold/);
  assert.match(agent14Row.note, /hold-1/);
  assert.match(agent14Row.note, /monthly_limit_exceeded/);

  const agent15Row = model.rows.find((r) => r.kind === "agent15");
  assert.ok(agent15Row);
  assert.equal(agent15Row.did, RECORDED_IDENTITIES.agent15.did);
  assert.equal(agent15Row.checks, 14);
  assert.deepEqual([agent15Row.allow, agent15Row.hold, agent15Row.block], [1, 5, 8]);
  assert.equal(agent15Row.credits, 4200);
  assert.equal(agent15Row.status, "live");
  assert.match(agent15Row.role, /first CAD household/);
  assert.match(agent15Row.role, /workshop pot/);
  assert.match(agent15Row.role, /86,400 s hold TTL/);
  assert.match(agent15Row.note, /DEFAULT hold TTL/);
  assert.match(agent15Row.note, /HOLD-LIMIT tightening that invalidates an already-pending hold/);
  assert.match(agent15Row.note, /daily-cap boundary pair/);
  assert.match(agent15Row.note, /daily cap also refuses an owner approval of a pending hold/);
  assert.match(agent15Row.note, /guardian's own payment obeys the same policy/);
  assert.match(agent15Row.note, /currency_mismatch \(GBP vs CAD\)/);

  const agent16Row = model.rows.find((r) => r.kind === "agent16");
  assert.ok(agent16Row);
  assert.equal(agent16Row.did, RECORDED_IDENTITIES.agent16.did);
  assert.equal(agent16Row.checks, 19);
  assert.deepEqual([agent16Row.allow, agent16Row.hold, agent16Row.block], [5, 6, 8]);
  assert.equal(agent16Row.credits, 5700);
  assert.equal(agent16Row.status, "live");
  assert.match(agent16Row.role, /first JPY household/);
  assert.match(agent16Row.role, /NO daily_limit/);
  assert.match(agent16Row.role, /60 s MINIMUM hold_ttl_secs boundary/);
  assert.match(agent16Row.note, /NO daily_limit key/);
  assert.match(agent16Row.note, /eight same-day charges ALLOW/);
  assert.match(agent16Row.note, /six invalid policies at set-policy/);
  assert.match(agent16Row.note, /60 s MIN hold TTL boundary/);
  assert.match(agent16Row.note, /exact ¥30,000 monthly-cap boundary pair/);
  assert.match(agent16Row.note, /currency_mismatch \(GBP vs JPY\)/);

  const agent17Row = model.rows.find((r) => r.kind === "agent17");
  assert.ok(agent17Row);
  assert.equal(agent17Row.did, RECORDED_IDENTITIES.agent17.did);
  assert.equal(agent17Row.checks, 15);
  assert.deepEqual([agent17Row.allow, agent17Row.hold, agent17Row.block], [0, 7, 8]);
  assert.equal(agent17Row.credits, 4500);
  assert.equal(agent17Row.status, "live");
  assert.match(agent17Row.role, /first SGD household/);
  assert.match(agent17Row.role, /APPROVAL-ONLY/);
  assert.match(agent17Row.note, /auto_approve_cents 0/);
  assert.match(agent17Row.note, /0 agent ALLOW receipts/);
  assert.match(agent17Row.note, /guardian's own payment is held/);
  assert.match(agent17Row.note, /exact S\$300\.00 monthly-cap boundary pair/);
  assert.match(agent17Row.note, /currency_mismatch \(GBP vs SGD\)/);

  const agent18Row = model.rows.find((r) => r.kind === "agent18");
  assert.ok(agent18Row);
  assert.equal(agent18Row.did, RECORDED_IDENTITIES.agent18.did);
  assert.equal(agent18Row.checks, 14);
  assert.deepEqual([agent18Row.allow, agent18Row.hold, agent18Row.block], [4, 0, 10]);
  assert.equal(agent18Row.credits, 4200);
  assert.equal(agent18Row.status, "live");
  assert.match(agent18Row.role, /first CHF household/);
  assert.match(agent18Row.role, /EMPTY HOLD BAND/);
  assert.match(agent18Row.note, /ZERO HOLD receipts/);
  assert.match(agent18Row.note, /CHF 0\.01 auto-approves/);
  assert.match(agent18Row.note, /deny-wins-over-allow/);
  assert.match(agent18Row.note, /7-day MAX hold_ttl_secs boundary/);
  assert.match(agent18Row.note, /exact CHF 100\.00 monthly-cap boundary pair/);
  assert.match(agent18Row.note, /currency_mismatch \(GBP vs CHF\)/);

  const agent19Row = model.rows.find((r) => r.kind === "agent19");
  assert.ok(agent19Row);
  assert.equal(agent19Row.did, RECORDED_IDENTITIES.agent19.did);
  assert.equal(agent19Row.checks, 14);
  assert.deepEqual([agent19Row.allow, agent19Row.hold, agent19Row.block], [2, 3, 9]);
  assert.equal(agent19Row.credits, 4200);
  assert.equal(agent19Row.status, "live");
  assert.match(agent19Row.role, /first AED household/);
  assert.match(agent19Row.role, /TIGHTEST LEGAL POT SHAPE/);
  assert.match(agent19Row.note, /hold_limit_cents == monthly_limit_cents/);
  assert.match(agent19Row.note, /FIRST live auto-band ALLOW that clears a pending hold/);
  assert.match(agent19Row.note, /one fils over the remaining 29,999/);
  assert.match(agent19Row.note, /spent == AED 500\.00 == hold == monthly/);
  assert.match(agent19Row.note, /currency_mismatch/);

  const agent20Row = model.rows.find((r) => r.kind === "agent20");
  assert.ok(agent20Row);
  assert.equal(agent20Row.did, RECORDED_IDENTITIES.agent20.did);
  assert.equal(agent20Row.checks, 12);
  assert.deepEqual([agent20Row.allow, agent20Row.hold, agent20Row.block], [2, 0, 10]);
  assert.equal(agent20Row.credits, 3600);
  assert.equal(agent20Row.status, "live");
  assert.match(agent20Row.role, /first NZD household/);
  assert.match(agent20Row.role, /ONE-PAYMENT POT/);
  assert.match(agent20Row.note, /auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ\$20\.00/);
  assert.match(agent20Row.note, /ZERO HOLD receipts/);
  assert.match(agent20Row.note, /daily_limit 1/);
  assert.match(agent20Row.note, /monthly_limit_exceeded is evaluated before daily_limit_reached/);
  assert.match(agent20Row.note, /mid-month monthly-limit raise/);
  assert.match(agent20Row.note, /daily_limit loosening/);
  assert.match(agent20Row.note, /daily_limit 1001/);
  assert.match(agent20Row.note, /currency_mismatch/);

  const orgRow = model.rows.find((r) => r.kind === "org");
  assert.ok(orgRow);
  assert.equal(orgRow.checks, 0);
  assert.equal(orgRow.status, "queued");

  assert.equal(model.journal.users.length, 1, "one live onboarding attempt is recorded (refused: not a registered user)");
  const attempt = model.journal.users[0];
  assert.equal(attempt.userDid, "did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889");
  assert.equal(attempt.label, "Amma");
  assert.equal(attempt.status, "failed");
  assert.equal(attempt.member_added, false);
  assert.equal(attempt.funded, false);
  assert.match(attempt.error ?? "", /does not exist — can't attribute a non-user/);
  assert.equal(model.onboarding_summary.funded, 0);
  assert.equal(model.onboarding_summary.failed, 1);

  const userRow = model.rows.find((r) => r.kind === "user");
  assert.ok(userRow);
  assert.equal(userRow.status, "queued");
  assert.equal(userRow.checks, 0);
  assert.equal(userRow.credits, 0);
  assert.match(userRow.role, /not onboarded/);
  assert.match(userRow.note, /onboarding journal: failed/);
});

test("traction: proof/traction.json is the deterministic artifact and is in sync", () => {
  const committed = JSON.parse(fs.readFileSync(path.join(repoRoot, "proof/traction.json"), "utf8"));
  const fresh = buildTractionArtifact(repoRoot);
  assert.deepEqual(committed, fresh, "run `npm run traction` after changing the log or the journal");
  assert.equal("generated_at" in committed, false, "the artifact has no timestamp so its sha256 is stable");
  assert.equal(committed.source.journal, "proof/onboarding_journal.json");
});

test("traction: HTML renders the numbers, the onboarding flow and escapes user labels", () => {
  const model = buildTractionModel(repoRoot, { now: T0 });
  const html = renderTractionHtml(model);
  assert.match(html, /DID ledger/);
  assert.match(html, /Household onboarding/);
  assert.match(html, /74,952\.01/);
  assert.match(html, /72,000/);
  assert.match(html, /2,952\.01/);
  assert.match(html, /ALLOW 87/);
  assert.match(html, /HOLD 71/);
  assert.match(html, /BLOCK 142/);
  assert.match(html, /8 on Kavach Guard — Mum, 6 on Kavach Guard — Dad/);
  assert.match(html, /9 on Kavach Guard — Nani, 7 on Kavach Guard — Carer/);
  assert.match(html, /13 household-8 checks on agent 10, Kavach Guard — Builder/);
  assert.match(html, /14 household-9 checks on agent 11, Kavach Guard — Papa, the first INR household/);
  assert.match(html, /15 household-10 checks on agent 12, Kavach Guard — Léa, the first EUR household/);
  assert.match(html, /16 household-11 checks on agent 13, Kavach Guard — Sam, the first USD household/);
  assert.match(html, /14 household-12 checks on agent 14, Kavach Guard — Anya, the first AUD household and the FIRST policy with NO merchant allowlist/);
  assert.match(html, /14 household-13 checks on agent 15, Kavach Guard — Kiran, the first CAD household/);
  assert.match(html, /19 household-14 checks on agent 16, Kavach Guard — Yuki, the first JPY household/);
  assert.match(html, /NO daily_limit key and hold_ttl_secs 60 = the minimum/);
  assert.match(html, /14 household-16 checks on agent 18, Kavach Guard — Marco, the first CHF household/);
  assert.match(html, /14 household-17 checks on agent 19, Kavach Guard — Aisha, the first AED household/);
  assert.match(html, /TIGHTEST LEGAL POT SHAPE: hold_limit_cents == monthly_limit_cents == AED 500\.00/);
  assert.match(html, /FIRST live auto-band ALLOW that clears a pending hold/);
  assert.match(html, /EMPTY HOLD BAND: auto_approve_cents == hold_limit_cents == CHF 50\.00/);
  assert.match(html, /ZERO HOLD receipts/);
  assert.match(html, /deny-wins-over-allow proof/);
  assert.match(html, /12 household-18 checks on agent 20, Kavach Guard — Tama, the first NZD household/);
  assert.match(html, /FIRST live ONE-PAYMENT POT \(auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ\$20\.00/);
  assert.match(html, /monthly_limit_exceeded is evaluated before daily_limit_reached when both caps are exhausted/);
  assert.match(html, /FIRST live mid-month monthly-limit raise \(2,000 → 4,000, no forget\)/);
  assert.match(html, /shared family vault/i);
  assert.match(html, /care pot/i);
  assert.match(html, /renovation pot/i);
  assert.match(html, /travel pot/i);
  assert.match(html, /campus pot/i);
  assert.match(html, /share-house pot/i);
  assert.match(html, /workshop pot/i);
  assert.match(html, /Tokyo allowance/i);
  assert.match(html, /Zurich apprenticeship pot/i);
  assert.match(html, /onboarding journal: failed/);
  assert.match(html, /can't attribute a non-user/);
  assert.match(html, /1 failed/);
  assert.match(html, /addOrganisationMember\(orgDid, userDid\)/);
  assert.match(html, /fundAgent\(userDid, toBaseUnits\(credits\), \{ fromOrg: orgDid \}\)/);
  assert.match(html, /href="\/judge"/);
  assert.match(html, /href="\/"/);

  // The empty-journal state still renders its explanatory empty message.
  const empty = buildTractionModel(repoRoot, { now: T0 });
  empty.journal.users = [];
  empty.rows = empty.rows.filter((r) => r.kind !== "user");
  assert.match(renderTractionHtml(empty), /No user DIDs onboarded yet/);

  // Unsafe journal labels must be escaped, and a funded user DID appears as a live row.
  const dirty = buildTractionModel(repoRoot, { now: T0 });
  dirty.onboarding_summary.funded = 1;
  dirty.onboarding_summary.total = 1;
  dirty.journal.users.push({
    userDid: `did:t3n:${"c".repeat(40)}`,
    label: "<script>alert(1)</script>",
    role: "household",
    credits: 3000,
    source: "org",
    status: "funded",
    member_added: true,
    funded: true,
    seq_no: 900,
    added_at: "2026-12-18T00:00:00.000Z",
    funded_at: "2026-12-18T00:00:01.000Z",
  });
  dirty.rows.push({
    did: `did:t3n:${"c".repeat(40)}`,
    short: "did:t3n:cccccccc…cccc",
    kind: "user",
    label: "<script>alert(1)</script>",
    role: "Household user DID (org-funded)",
    checks: 0,
    allow: 0,
    hold: 0,
    block: 0,
    credits: 3000,
    credits_note: "funded 3000 credits from the org balance (ledger seq 900)",
    status: "live",
    note: "onboarding journal: funded",
  });
  const dirtyHtml = renderTractionHtml(dirty);
  assert.equal(dirtyHtml.includes("<script>alert(1)</script>"), false);
  assert.match(dirtyHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(dirtyHtml, /ledger seq 900/);
  assert.match(dirtyHtml, /1 funded/);
});

test("traction: demo server serves /traction, /api/traction and links it from / and /judge", async () => {
  const clock = new ManualClock(T0);
  const policy = loadDemoPolicy();
  const { app } = await buildDemoApp({ policy, clock, notify: false });
  const server = createDemoServer(app, { demoPolicy: policy, clock: clock.now });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${base}/traction`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get("content-type") ?? "", /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /traction dashboard/);
    assert.match(html, /74,952\.01/);

    const jsonRes = await fetch(`${base}/api/traction`);
    assert.equal(jsonRes.status, 200);
    const model = (await jsonRes.json()) as any;
    assert.equal(model.receipts.total, 300);
    assert.equal(model.unique_dids.active, 21);
    assert.equal(model.credits.total_consumed, 74952.01);
    assert.equal(model.generated_at, T0);

    const dash = await (await fetch(`${base}/`)).text();
    assert.match(dash, /href="\/traction"/);
    const judge = await (await fetch(`${base}/judge`)).text();
    assert.match(judge, /href="\/traction"/);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("traction: formatCredits keeps integers clean and decimals at two places", () => {
  assert.equal(formatCredits(5400), "5,400");
  assert.equal(formatCredits(8352.01), "8,352.01");
  assert.equal(formatCredits(11052.01), "11,052.01");
  assert.equal(formatCredits(14352.01), "14,352.01");
  assert.equal(formatCredits(17952.01), "17,952.01");
  assert.equal(formatCredits(22152.01), "22,152.01");
  assert.equal(formatCredits(26952.01), "26,952.01");
  assert.equal(formatCredits(30852.01), "30,852.01");
  assert.equal(formatCredits(35052.01), "35,052.01");
  assert.equal(formatCredits(39552.01), "39,552.01");
  assert.equal(formatCredits(44352.01), "44,352.01");
  assert.equal(formatCredits(48552.01), "48,552.01");
  assert.equal(formatCredits(52752.01), "52,752.01");
  assert.equal(formatCredits(58452.01), "58,452.01");
  assert.equal(formatCredits(62952.01), "62,952.01");
  assert.equal(formatCredits(67152.01), "67,152.01");
  assert.equal(formatCredits(0), "0");
});
