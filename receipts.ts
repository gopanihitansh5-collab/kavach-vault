import { createHash } from "node:crypto";

/** Shape of the `receipt` object returned by the KavachVault `check-payment` contract function. */
export interface Receipt {
  seq: number;
  at: number;
  verdict: "ALLOW" | "HOLD" | "BLOCK";
  amount_cents: number;
  currency: string;
  merchant: string;
  category: string;
  payment_id: string;
  prev_head: string;
  head: string;
}

export const GENESIS = "0".repeat(64);

/**
 * Canonical body exactly as the Rust contract serialises it (fixed field order,
 * no spaces). MUST stay in sync with `Receipt::canonical_body` in
 * contract/src/logic.rs.
 */
export function canonicalBody(r: Receipt): string {
  return `{"seq":${r.seq},"at":${r.at},"verdict":"${r.verdict}","amount_cents":${r.amount_cents},"currency":"${r.currency}","merchant":"${r.merchant}","category":"${r.category}","payment_id":"${r.payment_id}"}`;
}

/** head = SHA-256(prev_head_hex_ascii + canonical_body) as lowercase hex. */
export function computeHead(prevHead: string, r: Receipt): string {
  return createHash("sha256").update(prevHead + canonicalBody(r), "utf8").digest("hex");
}

export interface ChainCheck {
  ok: boolean;
  detail: string;
}

/** Verify a receipt list is a contiguous, untampered chain starting at GENESIS. */
export function verifyChain(receipts: Receipt[]): ChainCheck {
  let prev = GENESIS;
  let seq = 0;
  for (const r of receipts) {
    if (r.seq !== seq + 1) {
      return { ok: false, detail: `expected seq ${seq + 1}, got ${r.seq}` };
    }
    if (r.prev_head !== prev) {
      return {
        ok: false,
        detail: `seq ${r.seq}: prev_head ${r.prev_head.slice(0, 12)}… does not link to ${prev.slice(0, 12)}…`,
      };
    }
    const h = computeHead(prev, r);
    if (h !== r.head) {
      return { ok: false, detail: `seq ${r.seq}: head ${r.head.slice(0, 12)}… != recomputed ${h.slice(0, 12)}…` };
    }
    prev = r.head;
    seq = r.seq;
  }
  return { ok: true, detail: `${receipts.length} receipt(s) verified; head ${prev.slice(0, 16)}…` };
}
