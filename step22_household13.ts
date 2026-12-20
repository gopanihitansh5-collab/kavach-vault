/**
 * Step 22 — household 13: KIRAN'S WORKSHOP POT — the FIRST CAD policy (sixth currency), the FIRST
 * live exercise of the contract's DEFAULT hold TTL (policy omits `hold_ttl_secs` → 86,400 s), the
 * FIRST live mid-run `set-policy` HOLD-LIMIT tightening that invalidates an ALREADY-PENDING hold
 * (owner approval refused `amount_above_hold_limit`, hold survives, restored limit → the same hold
 * approves), the FIRST live explicit DAILY-CAP boundary pair (the 5th charge of the day ALLOWs, the
 * next check BLOCKs `daily_limit_reached`), the FIRST live proof that the daily cap also refuses an
 * owner approval of a pending hold (hold not consumed), and the FIRST live proof that the guardian's
 * own payment obeys the same policy (owner auto-band ALLOW; owner above the ceiling BLOCK).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step22_household13.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,000 credits from the tenant
 * balance, frees a delegatee slot on the tenant's member-delegation document (full at 10 unique
 * delegatees after step 21) by retiring ALL grant rows of household 6's agent (T3N_AGENT6_DID,
 * Kavach Guard — Mum; its 8 receipts stay pinned). Platform finding: the 10-delegatee cap counts
 * unique grantees, so retiring agent 1's `pausevault` row alone did NOT free a slot while its
 * `voicepay` row remained (observed 2026-12-20: `delegatees exceeds maximum of 10 entries`).
 * Grants the new agent `pausevault::check-payment`
 * v0.1.1 only, installs the CAD workshop policy (`contract/examples/policy_workshop_cad.json`:
 * currency CAD, auto ≤ C$30, hold ≤ C$150, C$400 monthly pot, 5 payments/day, categories
 * timber/hardware/tools/delivery/paint, allowed merchants canadian-tire/home-depot/rona/
 * home-hardware/post-canada, blocked casino/crypto-exchange/gift-cards, NO `hold_ttl_secs` key →
 * contract default 86,400 s hold TTL) and runs twenty-two live checks against the vault:
 *   kiran k-1 canadian-tire hardware 3000 (== auto line)         ALLOW auto_approve
 *   kiran k-2 home-depot timber 3001 (auto + 1 cent)             HOLD  guardian_approval_required
 *        ^ hold.expires_at − receipt.at == 86,400 s (DEFAULT TTL — first live proof)
 *   kiran k-2 guardian_approved=true (agent)                     HOLD  approval_requires_owner
 *   owner approve k-2 timber 3001                                ALLOW guardian_approved
 *   kiran k-3 home-depot tools 12000 (C$120, hold band)          HOLD  guardian_approval_required
 *   [owner set-policy TIGHT: hold_limit C$150 → C$100, no forget]
 *   owner approve k-3 tools 12000 (pending hold above new limit) BLOCK amount_above_hold_limit
 *   kiran k-4 canadian-tire hardware 10001 (above the C$100 cap) BLOCK amount_above_hold_limit
 *   [owner set-policy RESTORE: hold_limit C$100 → C$150, no forget]
 *   owner approve k-3 tools 12000 (the SAME hold, still live)    ALLOW guardian_approved
 *   kiran k-3 replay after approval                              BLOCK duplicate_payment
 *   kiran k-5 casino hardware 2000                               BLOCK merchant_blocked
 *   kiran k-6 home-depot crypto 2000                             BLOCK category_not_allowed
 *   kiran k-7 rona timber 2000 GBP                               BLOCK currency_mismatch
 *   kiran k-8 sally-beauty hardware 2000 (not on allowlist)      BLOCK merchant_not_allowed
 *   kiran k-9 home-depot tools 15001 (== hold line + 1 cent)     BLOCK amount_above_hold_limit
 *   kiran k-10 home-depot tools 15000 (== hold line)             HOLD  guardian_approval_required
 *   owner approve k-10 tools 14999 (different amount)            BLOCK hold_mismatch
 *   owner approve k-10 tools 15000                               ALLOW guardian_approved
 *   kiran k-13 home-depot paint 4000 (HOLD; day count stays 4)   HOLD  guardian_approval_required
 *   [owner status mid-run: day_txn_count 4, spent 33,001]
 *   owner o-1 canadian-tire hardware 1500 (owner's own payment)   ALLOW auto_approve   ← 5th charge of the day
 *   owner approve k-13 paint 4000 (day cap full)                 BLOCK daily_limit_reached (hold NOT consumed)
 *   kiran k-12 home-depot paint 2500 (day cap full)              BLOCK daily_limit_reached
 *   owner o-2 home-depot tools 15001 (owner above the ceiling)   BLOCK amount_above_hold_limit
 *
 * Writes: proof/step22_household13_run.log, proof/step22_household13_state.json
 * Idempotent: existing T3N_AGENT15_DID is reused; funding is recorded in .step22_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step22_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT15_NAME = "Kavach Guard — Kiran";
const AGENT_CREDITS = 5000;
const POLICY_FILE = `${REPO}/contract/examples/policy_workshop_cad.json`;
const POLICY_TIGHT_FILE = `${REPO}/contract/examples/policy_workshop_cad_tight.json`;
const DEFAULT_TTL_SECS = 86400;

function readRT(): Record<string, string> {
  const o: Record<string, string> = {};
  for (const l of fs.readFileSync(RT, "utf8").split("\n")) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) o[m[1]] = m[2];
  }
  return o;
}
function writeRT(o: Record<string, string>) {
  fs.writeFileSync(RT, Object.entries(o).map(([k, v]) => `${k}=${v}`).join("\n") + "\n", { mode: 0o600 });
  try { fs.chmodSync(RT, 0o600); } catch {}
}

const rt = readRT();
const contractName = rt.T3N_CONTRACT_PAUSEVAULT;
const version = rt.T3N_CONTRACT_PAUSEVAULT_VERSION || "0.1.1";
const orgDid = rt.T3N_ORG_DID;
if (!contractName || !orgDid) throw new Error("missing contract / org in runtime env");

const lines: string[] = [];
function out(s = ""): void {
  lines.push(s);
  console.log(s);
}

const { t3n, tenantDid } = await getClient();
out("== Step 22 — household 13: Kiran's workshop pot, one agent (Kavach Guard — Kiran), first CAD policy, first live DEFAULT hold TTL (86,400 s), first live hold-limit tightening that invalidates a pending hold, first live daily-cap boundary pair + owner-boundary proofs ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 13.
async function ensureAgent(
  didKey: string,
  apiKeyKey: string,
  keyIdKey: string,
  name: string,
): Promise<{ did: string; apiKey: string; keyId: string }> {
  if (rt[didKey]) {
    out(`reusing agent: ${rt[didKey]} (${name})`);
    return { did: rt[didKey], apiKey: rt[apiKeyKey], keyId: rt[keyIdKey] };
  }
  const created: any = await t3n.createAgent(orgDid, name);
  const did = created.agentDid?.value ?? String(created.agentDid);
  rt[didKey] = did;
  rt[apiKeyKey] = created.apiKey;
  rt[keyIdKey] = created.keyId;
  writeRT(rt);
  out(`created agent: ${did} (${name}), keyId ${created.keyId}`);
  return { did, apiKey: created.apiKey, keyId: created.keyId };
}

const kiran = await ensureAgent("T3N_AGENT15_DID", "T3N_AGENT15_API_KEY", "T3N_AGENT15_KEY_ID", AGENT15_NAME);
if (!kiran.apiKey) throw new Error("missing kiran API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_kiran) {
  const seq: any = await t3n.fundAgent(kiran.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 13 (Kiran, CAD workshop pot) agent credit — 14 delegated checks",
  });
  state.funded_kiran = true;
  state.funding_seq_kiran = seq?.seqNo ?? seq;
  state.credits_kiran = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to kiran ${kiran.did} (seq ${state.funding_seq_kiran})`);
} else {
  out(`already funded ${state.credits_kiran} credits to kiran (seq ${state.funding_seq_kiran})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the Kiran agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents
// 1, 6–14). The cap counts unique grantees, so deleting only one row of a grantee that still has
// another row does NOT free a slot (step 22's first attempt deleted agent 1's pausevault row but
// kept its voicepay row and was refused: `delegatees exceeds maximum of 10 entries`). Free ONE
// slot by retiring ALL grant rows of household 6's agent (T3N_AGENT6_DID, Kavach Guard — Mum):
// its 8 receipts stay pinned and every code it proved is re-proved by later households.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(kiran.did)) {
    out(`grant already present: Kiran → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT6_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT6_DID in runtime env (expected household 6's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 6's agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 6's agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 6's agent (Mum, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: kiran.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Kiran → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the CAD workshop policy).
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PACE_MS = 4_000;
const RATE_WAIT_MS = 62_000;

async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const rateLimited = e?.status === 429 || /rate limit|fuel_per_minute/i.test(msg);
      if (rateLimited && attempt < 3) {
        out(`  [${label}] rate-limited; waiting ${RATE_WAIT_MS / 1000}s (attempt ${attempt}/3)`);
        await sleep(RATE_WAIT_MS);
        continue;
      }
      throw e;
    }
  }
  throw new Error("unreachable");
}

async function ownerCall(label: string, function_name: string, input: unknown): Promise<any> {
  const res = await withRetry(label, async () => {
    const r = await t3n.executeAndDecode({
      contract_id: contractName,
      contract_version: version,
      function_name,
      input,
    } as any);
    await sleep(PACE_MS);
    return r;
  });
  return res;
}

out("");
out("== reset vault (owner forget + set-policy policy_workshop_cad.json — NO hold_ttl_secs key) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
const tightPolicy = JSON.parse(fs.readFileSync(POLICY_TIGHT_FILE, "utf8"));
if (policy.hold_ttl_secs !== undefined) throw new Error("workshop policy must omit hold_ttl_secs (default TTL proof)");
if (tightPolicy.hold_limit_cents !== 10000) throw new Error("tight policy must lower hold_limit_cents to 10000");
out(`policy: ${JSON.stringify(policy)}`);
out(`policy (tight): ${JSON.stringify(tightPolicy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Twenty-two evaluated checks as Kiran / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let defaultTtlDelta: number | null = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`kiran check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: kiran.apiKey,
      request: {
        contract_id: contractName,
        contract_version: version,
        function_name: "check-payment",
        pii_did: tenantDid,
        input,
      },
    });
    await sleep(PACE_MS);
    return r;
  });
  if (res?.receipt) receipts.push(res.receipt as Receipt);
  out(`kiran ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
  if (res?.receipt) {
    out(`   receipt seq=${res.receipt.seq} prev=${String(res.receipt.prev_head).slice(0, 12)}… head=${String(res.receipt.head).slice(0, 12)}…`);
  }
  return res;
}

async function ownerApprove(label: string, input: unknown): Promise<any> {
  const res = await withRetry(label, async () => {
    const r = await t3n.executeAndDecode({
      contract_id: contractName,
      contract_version: version,
      function_name: "check-payment",
      input,
    } as any);
    await sleep(PACE_MS);
    return r;
  });
  if (res?.receipt) receipts.push(res.receipt as Receipt);
  out(`${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
  if (res?.receipt) {
    out(`   receipt seq=${res.receipt.seq} prev=${String(res.receipt.prev_head).slice(0, 12)}… head=${String(res.receipt.head).slice(0, 12)}…`);
  }
  return res;
}

function expect(label: string, res: any, verdict: string, reasons?: string[]): void {
  if (!res) return failures.push(`${label}: no response`);
  if (res.verdict !== verdict) failures.push(`${label}: expected ${verdict}, got ${res.verdict}`);
  if (reasons && JSON.stringify(res.reasons) !== JSON.stringify(reasons)) {
    failures.push(`${label}: expected reasons ${JSON.stringify(reasons)}, got ${JSON.stringify(res.reasons)}`);
  }
}

out("");
out("== checks as household 13 (Kiran, C$400 workshop pot, CAD, allowlist, default 86,400 s hold TTL, daily limit 5) ==");
try {
  expect(
    "kiran k-1 canadian-tire hardware 3000 (== the C$30.00 auto line)",
    await agentCheck("k-1 canadian-tire hardware 3000 (== auto line: ALLOW)", {
      amount_cents: 3000, currency: "CAD", merchant: "canadian-tire", category: "hardware", payment_id: "k-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // FIRST live proof of the DEFAULT hold TTL: the policy has no hold_ttl_secs key, so the contract
  // applies hold_ttl_secs.unwrap_or(86_400). The returned hold must expire exactly 86,400 s after
  // the receipt's `at` (the same cluster timestamp), not the 60 s every earlier policy set.
  const k2 = await agentCheck("k-2 home-depot timber 3001 (auto + 1 cent; DEFAULT hold TTL)", {
    amount_cents: 3001, currency: "CAD", merchant: "home-depot", category: "timber", payment_id: "k-2",
  });
  expect("kiran k-2 home-depot timber 3001 (auto + 1: HOLD, default TTL)", k2, "HOLD", ["guardian_approval_required"]);
  if (k2?.hold?.expires_at && k2?.receipt?.at) {
    defaultTtlDelta = k2.hold.expires_at - k2.receipt.at;
    out(`   default TTL check: hold.expires_at ${k2.hold.expires_at} − receipt.at ${k2.receipt.at} = ${defaultTtlDelta} s (expected ${DEFAULT_TTL_SECS})`);
    if (defaultTtlDelta !== DEFAULT_TTL_SECS) {
      failures.push(`default hold TTL: expected ${DEFAULT_TTL_SECS} s, got ${defaultTtlDelta} s`);
    }
  } else {
    failures.push("default hold TTL: HOLD response carried no hold.expires_at / receipt.at");
  }
  expect(
    "kiran k-2 guardian_approved=true (agent cannot self-approve)",
    await agentCheck("k-2 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 3001, currency: "CAD", merchant: "home-depot", category: "timber", payment_id: "k-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve k-2 home-depot timber 3001",
    await ownerApprove("owner approve k-2 home-depot timber 3001", {
      amount_cents: 3001, currency: "CAD", merchant: "home-depot", category: "timber", payment_id: "k-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Hold-limit tightening with a LIVE pending hold.
  expect(
    "kiran k-3 home-depot tools 12000 (C$120, hold band → pending hold)",
    await agentCheck("k-3 home-depot tools 12000 (C$120 in the hold band)", {
      amount_cents: 12000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-3",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  out("");
  out("== mid-run set-policy TIGHTEN: hold_limit C$150 → C$100 (no forget; k-3's C$120 hold is still pending) ==");
  const tightSet = await ownerCall("set-policy tight", "set-policy", tightPolicy);
  out(`set-policy (tight): ${JSON.stringify(tightSet)}`);
  // amount > hold_limit is checked before the pending hold: even the owner's approval is refused,
  // and the hold is NOT consumed (delete_hold is false on BLOCK).
  expect(
    "owner approve k-3 tools 12000 while hold_limit is C$100 (pending hold invalidated)",
    await ownerApprove("owner approve k-3 home-depot tools 12000 (after tightening to C$100: BLOCK)", {
      amount_cents: 12000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-3", guardian_approved: true,
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "kiran k-4 canadian-tire hardware 10001 (hold line + 1 cent under the tightened C$100 limit)",
    await agentCheck("k-4 canadian-tire hardware 10001 (above the tightened C$100.00 limit)", {
      amount_cents: 10001, currency: "CAD", merchant: "canadian-tire", category: "hardware", payment_id: "k-4",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  out("");
  out("== mid-run set-policy RESTORE: hold_limit C$100 → C$150 (no forget; k-3's hold survived the block) ==");
  const restoreSet = await ownerCall("set-policy restore", "set-policy", policy);
  out(`set-policy (restore): ${JSON.stringify(restoreSet)}`);
  expect(
    "owner approve k-3 home-depot tools 12000 (same hold, after restoring C$150)",
    await ownerApprove("owner approve k-3 home-depot tools 12000 (same pending hold, restored limit: ALLOW)", {
      amount_cents: 12000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-3", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "kiran k-3 replay after approval (duplicate)",
    await agentCheck("k-3 replay after approval (duplicate)", {
      amount_cents: 12000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-3",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  expect(
    "kiran k-5 casino hardware 2000 (blocked merchant)",
    await agentCheck("k-5 casino hardware 2000 (blocked merchant)", {
      amount_cents: 2000, currency: "CAD", merchant: "casino", category: "hardware", payment_id: "k-5",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "kiran k-6 home-depot crypto 2000 (category not allowed)",
    await agentCheck("k-6 home-depot crypto 2000 (category not allowed)", {
      amount_cents: 2000, currency: "CAD", merchant: "home-depot", category: "crypto", payment_id: "k-6",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "kiran k-7 rona timber 2000 GBP (currency mismatch on a CAD pot)",
    await agentCheck("k-7 rona timber 2000 GBP (currency mismatch)", {
      amount_cents: 2000, currency: "GBP", merchant: "rona", category: "timber", payment_id: "k-7",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "kiran k-8 sally-beauty hardware 2000 (not on allowlist)",
    await agentCheck("k-8 sally-beauty hardware 2000 (not on the allowlist)", {
      amount_cents: 2000, currency: "CAD", merchant: "sally-beauty", category: "hardware", payment_id: "k-8",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "kiran k-9 home-depot tools 15001 (hold line + 1 cent)",
    await agentCheck("k-9 home-depot tools 15001 (hold line + 1 cent: BLOCK)", {
      amount_cents: 15001, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-9",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "kiran k-10 home-depot tools 15000 (== the C$150.00 hold line)",
    await agentCheck("k-10 home-depot tools 15000 (== hold line: HOLD)", {
      amount_cents: 15000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-10",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve k-10 amount 14999 (hold mismatch)",
    await ownerApprove("owner approve k-10 amount 14999 (hold mismatch)", {
      amount_cents: 14999, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-10", guardian_approved: true,
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "owner approve k-10 home-depot tools 15000",
    await ownerApprove("owner approve k-10 home-depot tools 15000", {
      amount_cents: 15000, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "k-10", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Daily-cap boundary. After four ALLOW charges (3,000 + 3,001 + 12,000 + 15,000 = 33,001) the
  // day count is 4. A HOLD does not consume a daily slot; the owner's own C$15 payment is the
  // fifth and LAST allowed charge of the day; the next two checks are refused daily_limit_reached.
  expect(
    "kiran k-13 home-depot paint 4000 (HOLD while day count is 4 — holds do not consume a daily slot)",
    await agentCheck("k-13 home-depot paint 4000 (HOLD; day count stays 4)", {
      amount_cents: 4000, currency: "CAD", merchant: "home-depot", category: "paint", payment_id: "k-13",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  const mid = await ownerCall("status mid-run", "status", {});
  out(`status mid-run (before the 5th charge): spent=${mid?.spent_cents} txn_count=${mid?.txn_count} day_txn_count=${mid?.day_txn_count} chain.seq=${mid?.chain?.seq}`);
  if (mid?.day_txn_count !== 4) failures.push(`mid-run status day_txn_count: expected 4, got ${mid?.day_txn_count}`);
  if (mid?.spent_cents !== 33001) failures.push(`mid-run status spent_cents: expected 33001, got ${mid?.spent_cents}`);

  // FIRST live proof the guardian's own payment goes through the same policy: owner self-call in
  // the auto band → ALLOW auto_approve, and it fills the daily cap (day_txn_count 4 → 5).
  expect(
    "owner o-1 canadian-tire hardware 1500 (owner's own payment in the auto band — 5th charge of the day)",
    await ownerApprove("owner o-1 canadian-tire hardware 1500 (owner's own auto-band payment)", {
      amount_cents: 1500, currency: "CAD", merchant: "canadian-tire", category: "hardware", payment_id: "o-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  // Daily cap full: even the owner's approval of the pending k-13 hold is refused; the hold is NOT consumed.
  expect(
    "owner approve k-13 paint 4000 (day cap full: approval refused, hold not consumed)",
    await ownerApprove("owner approve k-13 home-depot paint 4000 (day cap full: BLOCK)", {
      amount_cents: 4000, currency: "CAD", merchant: "home-depot", category: "paint", payment_id: "k-13", guardian_approved: true,
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "kiran k-12 home-depot paint 2500 (day cap full: BLOCK daily_limit_reached)",
    await agentCheck("k-12 home-depot paint 2500 (day cap full: BLOCK)", {
      amount_cents: 2500, currency: "CAD", merchant: "home-depot", category: "paint", payment_id: "k-12",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  // The single-payment ceiling is checked before the daily cap — and binds the owner too.
  expect(
    "owner o-2 home-depot tools 15001 (owner above the C$150.00 ceiling)",
    await ownerApprove("owner o-2 home-depot tools 15001 (owner above the ceiling: BLOCK)", {
      amount_cents: 15001, currency: "CAD", merchant: "home-depot", category: "tools", payment_id: "o-2",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
} catch (e: any) {
  failures.push(`agent call failed: ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== status (owner) + chain verification ==");
let st: any;
try {
  st = await t3n.executeAndDecode({ contract_id: contractName, contract_version: version, function_name: "status", input: {} });
  out(`status: ${JSON.stringify(st)}`);
} catch (e: any) {
  out(`status err: ${String(e?.message ?? e).slice(0, 200)}`);
  failures.push("status failed");
}

const chain = verifyChain(receipts);
out(`receipt chain (${receipts.length} receipts): ${chain.ok ? "VERIFIED" : "FAILED"} — ${chain.detail}`);
if (!chain.ok) failures.push(`chain: ${chain.detail}`);
if (receipts.length !== 22) failures.push(`expected 22 receipts, got ${receipts.length}`);
const tally = { ALLOW: 0, HOLD: 0, BLOCK: 0 } as Record<string, number>;
for (const r of receipts) tally[r.verdict] = (tally[r.verdict] ?? 0) + 1;
out(`verdict tally: ALLOW ${tally.ALLOW} / HOLD ${tally.HOLD} / BLOCK ${tally.BLOCK}`);
if (tally.ALLOW !== 5 || tally.HOLD !== 5 || tally.BLOCK !== 12) {
  failures.push(`verdict tally: expected 5/5/12, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 22) failures.push(`status chain.seq: expected 22, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 34501) failures.push(`status spent_cents: expected 34501, got ${st.spent_cents}`);
if (st && st.txn_count !== 5) failures.push(`status txn_count: expected 5, got ${st.txn_count}`);
if (st && st.day_txn_count !== 5) failures.push(`status day_txn_count: expected 5, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 5499) failures.push(`status monthly_remaining_cents: expected 5499, got ${st.monthly_remaining_cents}`);
if (st && st.policy?.currency !== "CAD") failures.push(`status policy.currency: expected CAD, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 3000) failures.push(`status policy.auto_approve_cents: expected 3000, got ${st.policy?.auto_approve_cents}`);
if (st && st.policy?.hold_limit_cents !== 15000) failures.push(`status policy.hold_limit_cents: expected 15000 (restored), got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== 40000) failures.push(`status policy.monthly_limit_cents: expected 40000, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.daily_limit !== 5) failures.push(`status policy.daily_limit: expected 5, got ${st.policy?.daily_limit}`);
if (st && st.policy?.hold_ttl_secs !== undefined) failures.push(`status policy.hold_ttl_secs: expected absent (default TTL), got ${JSON.stringify(st.policy?.hold_ttl_secs)}`);
if (st && st.has_policy !== true) failures.push("status has_policy: expected true");
out(`default hold TTL observed: ${defaultTtlDelta} s (expected ${DEFAULT_TTL_SECS})`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD13: ALL OK" : `HOUSEHOLD13 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step22_household13_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step22_household13_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent15Did: kiran.did,
      agent15Name: AGENT15_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      policyTight: tightPolicy,
      defaultTtlSecsObserved: defaultTtlDelta,
      funding: {
        kiran: {
          credits: state.credits_kiran,
          seq: state.funding_seq_kiran,
        },
      },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent15Did = kiran.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
