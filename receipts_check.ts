import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GENESIS, canonicalBody, computeHead, verifyChain, type Receipt } from "./receipts.ts";

function seal(
  prev: string,
  seq: number,
  at: number,
  verdict: Receipt["verdict"],
  amount: number,
  merchant: string,
  category: string,
  paymentId: string,
): Receipt {
  const r: Receipt = {
    seq, at, verdict, amount_cents: amount, currency: "GBP", merchant, category, payment_id: paymentId, prev_head: prev, head: "",
  };
  r.head = computeHead(prev, r);
  return r;
}

const r1 = seal(GENESIS, 1, 1000, "ALLOW", 1250, "tesco", "groceries", "p-1");
assert.equal(
  canonicalBody(r1),
  '{"seq":1,"at":1000,"verdict":"ALLOW","amount_cents":1250,"currency":"GBP","merchant":"tesco","category":"groceries","payment_id":"p-1"}',
);
assert.equal(r1.head, createHash("sha256").update(GENESIS + canonicalBody(r1), "utf8").digest("hex"));

const r2 = seal(r1.head, 2, 1010, "HOLD", 4200, "school-fees", "education", "p-2");
const r3 = seal(r2.head, 3, 1020, "BLOCK", 12000, "tesco", "groceries", "p-3");
assert.equal(r2.prev_head, r1.head);
assert.equal(verifyChain([r1, r2, r3]).ok, true);

// tampering with any field breaks the chain
const tampered: Receipt = { ...r2, amount_cents: 4201 };
assert.equal(verifyChain([r1, tampered, r3]).ok, false);

// a gap in seq is rejected
assert.equal(verifyChain([r1, r3]).ok, false);

// a broken prev_head link is rejected
assert.equal(verifyChain([r1, { ...r2, prev_head: GENESIS }]).ok, false);

// a chain that does not start at genesis is rejected
assert.equal(verifyChain([r2]).ok, false);

console.log("receipts verifier: all assertions passed");
