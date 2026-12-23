/**
 * Step 27 — household 18: TAMA'S AUCKLAND FLAT POT — the FIRST NZD policy (eleventh currency:
 * GBP, INR, EUR, USD, AUD, CAD, JPY, SGD, CHF, AED, NZD) and the FIRST live ONE-PAYMENT POT:
 * `auto_approve_cents == hold_limit_cents == monthly_limit_cents` (all three NZ$20.00). The
 * validator requires only `auto <= hold <= monthly`, so this is the legal extreme where a SINGLE
 * auto-band ALLOW consumes the entire monthly pot and the hold band is empty.
 *
 * It also proves:
 *   - the FIRST live policy with `daily_limit: 1` (the minimum) — and the rule-order pairing that
 *     comes with it: when the pot is full AND the day is used up, `monthly_limit_exceeded` is the
 *     reason (monthly evaluated before daily); once the owner raises the monthly limit with NO
 *     `forget`, the SAME 1-cent payment is BLOCK `daily_limit_reached` while room remains — and
 *     after the owner loosens daily_limit 1 → 2 (no `forget`) the next NZ$20.00 auto-approves;
 *   - duplicate_payment is checked BEFORE the monthly/daily caps (replay of the spent payment
 *     blocks `duplicate_payment`, not `monthly_limit_exceeded`);
 *   - the first live mid-month `monthly_limit_cents` RAISE at `set-policy` (2,000 → 4,000, no
 *     `forget`): the ledger keeps `spent_cents 2000`, the room returns (0 → 2000), the chain
 *     continues;
 *   - the first live REJECTION of `daily_limit: 1001` (above the 1..1000 validator range) — a
 *     new invalid-policy boundary (nothing stored);
 *   - ceiling-before-pot on 2001 (amount_above_hold_limit), the guardian's own payments refused by
 *     the same caps (o-1, o-2), GBP currency_mismatch, merchant_not_allowed, merchant_blocked,
 *     category_not_allowed.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step27_household18.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,000 credits from the tenant balance,
 * frees a delegatee slot on the tenant's member-delegation document (full at 10 unique delegatees
 * after step 26) by retiring ALL grant rows of household 11's agent (T3N_AGENT13_DID, Kavach
 * Guard — Sam; his 19 receipts stay pinned and his mid-run auto loosening is re-proved by Aisha's
 * 300 s run in step 26), grants the new agent `pausevault::check-payment` v0.1.1 only, resets the
 * vault (`forget`), rejects `daily_limit: 1001`, installs
 * `contract/examples/policy_auckland_nzd.json` (NZD, auto == hold == monthly == NZ$20.00,
 * 1 payment/day, no hold_ttl_secs key), then runs fourteen live checks:
 *
 *   tama t-1 countdown groceries 2000 (NZ$20.00 == auto == hold == monthly)  ALLOW auto_approve
 *        ^ the ONE-PAYMENT POT: spent 2000 == monthly 2000, 1/1 payments today
 *   tama t-1 replay                                                           BLOCK duplicate_payment
 *        ^ duplicate is checked BEFORE the exhausted monthly + daily caps
 *   tama t-2 paknsave food 2000 (pot full & day full)                        BLOCK monthly_limit_exceeded
 *        ^ monthly wins over daily when both are exhausted
 *   tama t-3 paknsave food 1 (NZ$0.01 — pot full)                            BLOCK monthly_limit_exceeded
 *   tama t-4 countdown groceries 2001 (1 cent over the ceiling)              BLOCK amount_above_hold_limit
 *   tama t-5 countdown groceries 2000 GBP                                    BLOCK currency_mismatch
 *   tama t-6 kfc food 500 (not on the allowlist)                             BLOCK merchant_not_allowed
 *   tama t-7 casino food 500                                                 BLOCK merchant_blocked
 *   tama t-8 countdown fuel 500 (category not allowed)                       BLOCK category_not_allowed
 *   owner o-1 countdown groceries 100 (guardian's own payment)                BLOCK monthly_limit_exceeded
 *   (owner set-policy: monthly 2000 → 4000, NO forget — spent stays 2000, room 0 → 2000)
 *   tama t-9 countdown groceries 1 (room 2000, day 1/1)                      BLOCK daily_limit_reached
 *        ^ FIRST live daily_limit = 1 cap; contrasts with t-2/t-3 (monthly won there)
 *   (owner set-policy: daily_limit 1 → 2, NO forget)
 *   tama t-10 countdown groceries 2000 (≤ auto)                              ALLOW auto_approve
 *        ^ spent 4000 == the raised monthly cap, 2/2 payments today
 *   tama t-11 countdown groceries 1 (pot full again)                         BLOCK monthly_limit_exceeded
 *   owner o-2 countdown groceries 100                                        BLOCK monthly_limit_exceeded
 *
 * Writes: proof/step27_household18_run.log, proof/step27_household18_state.json
 * Idempotent: existing T3N_AGENT20_DID is reused; funding is recorded in .step27_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step27_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT20_NAME = "Kavach Guard — Tama";
const AGENT_CREDITS = 5000;
const POLICY_FILE = `${REPO}/contract/examples/policy_auckland_nzd.json`;
const POLICY_RAISE_FILE = `${REPO}/contract/examples/policy_auckland_nzd_raise.json`;
const POLICY_DAILY2_FILE = `${REPO}/contract/examples/policy_auckland_nzd_daily2.json`;
const EXPECTED_RECEIPTS = 14;
const AUTO = 2000;
const HOLD_LIMIT = 2000;
const MONTHLY = 2000;
const MONTHLY_RAISED = 4000;
const DAILY = 1;
const DAILY_RAISED = 2;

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
out("== Step 27 — household 18: Tama's Auckland flat pot, one agent (Kavach Guard — Tama), first NZD policy, FIRST live ONE-PAYMENT POT (auto == hold == monthly == NZ$20.00), first live daily_limit 1, first live mid-month monthly-limit raise, 11th currency ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 18.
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

const tama = await ensureAgent("T3N_AGENT20_DID", "T3N_AGENT20_API_KEY", "T3N_AGENT20_KEY_ID", AGENT20_NAME);
if (!tama.apiKey) throw new Error("missing tama API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
const beforeBalanceStr = formatTokens(beforeBalance.available);
out(`tenant balance before: ${beforeBalanceStr}`);
if (!state.funded_tama) {
  const seq: any = await t3n.fundAgent(tama.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 18 (Tama, NZD one-payment pot) agent credit — 12 delegated checks",
  });
  state.funded_tama = true;
  state.funding_seq_tama = seq?.seqNo ?? seq;
  state.credits_tama = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to tama ${tama.did} (seq ${state.funding_seq_tama})`);
} else {
  out(`already funded ${state.credits_tama} credits to tama (seq ${state.funding_seq_tama})`);
}
const afterFund: any = await t3n.getBalance();
const afterFundStr = formatTokens(afterFund.available);
out(`tenant balance after funding: ${afterFundStr}`);

// 3. Delegation: the Tama agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents 1, 8, 11,
// 13–19). Free ONE slot by retiring ALL grant rows of household 11's agent (T3N_AGENT13_DID,
// Kavach Guard — Sam): his 19 receipts stay pinned and his mid-run auto loosening is re-proved by
// household 17 (step 26).
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(tama.did)) {
    out(`grant already present: Tama → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT13_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT13_DID in runtime env (expected household 11's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 11's agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 11's agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 11's agent (Sam, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: tama.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Tama → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget), reject daily_limit 1001, install the NZD one-payment pot.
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
out("== reset vault (owner forget) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
const policyRaise = JSON.parse(fs.readFileSync(POLICY_RAISE_FILE, "utf8"));
const policyDaily2 = JSON.parse(fs.readFileSync(POLICY_DAILY2_FILE, "utf8"));
if (policy.currency !== "NZD") throw new Error("Auckland policy must be NZD");
if (policy.auto_approve_cents !== AUTO) throw new Error(`Auckland policy must set auto_approve_cents ${AUTO}`);
if (policy.hold_limit_cents !== HOLD_LIMIT) throw new Error(`Auckland policy must set hold_limit_cents ${HOLD_LIMIT}`);
if (policy.monthly_limit_cents !== MONTHLY) throw new Error(`Auckland policy must set monthly_limit_cents ${MONTHLY}`);
if (!(policy.auto_approve_cents === policy.hold_limit_cents && policy.hold_limit_cents === policy.monthly_limit_cents)) {
  throw new Error("Auckland policy must be the ONE-PAYMENT POT: auto_approve_cents == hold_limit_cents == monthly_limit_cents");
}
if (policy.daily_limit !== DAILY) throw new Error(`Auckland policy must set daily_limit ${DAILY}`);
if ("hold_ttl_secs" in policy) throw new Error("Auckland policy must omit hold_ttl_secs (empty hold band)");
if (policyRaise.monthly_limit_cents !== MONTHLY_RAISED || policyRaise.daily_limit !== DAILY) {
  throw new Error("Auckland raise policy must set monthly_limit_cents 4000 and keep daily_limit 1");
}
if (policyRaise.auto_approve_cents !== AUTO || policyRaise.hold_limit_cents !== HOLD_LIMIT) {
  throw new Error("Auckland raise policy must keep auto_approve_cents == hold_limit_cents == 2000");
}
if (policyDaily2.monthly_limit_cents !== MONTHLY_RAISED || policyDaily2.daily_limit !== DAILY_RAISED) {
  throw new Error("Auckland daily2 policy must set monthly_limit_cents 4000 and daily_limit 2");
}
out(`policy: ${JSON.stringify(policy)}`);
out(`raise policy (monthly ${MONTHLY} → ${MONTHLY_RAISED}, everything else identical): ${JSON.stringify(policyRaise)}`);
out(`daily2 policy (daily_limit ${DAILY} → ${DAILY_RAISED}, everything else identical): ${JSON.stringify(policyDaily2)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);

out("");
out("== invalid policy at set-policy: daily_limit 1001 = MAX_DAILY_LIMIT + 1 (expect refusal; the upper bound of the daily cap) ==");
const invalidPolicies: { name: string; policy: any; status: string; message: string }[] = [
  { name: "daily_limit 1001 above the 1..1000 range", policy: { ...policy, daily_limit: 1001 }, status: "", message: "" },
];
const invalidFailures: string[] = [];
for (const bad of invalidPolicies) {
  try {
    const res = await ownerCall(`set-policy invalid (${bad.name})`, "set-policy", bad.policy);
    bad.status = "UNEXPECTED_SUCCESS";
    bad.message = JSON.stringify(res).slice(0, 160);
    invalidFailures.push(`invalid policy "${bad.name}": expected a refusal but set-policy succeeded`);
    out(`invalid policy [${bad.name}]: UNEXPECTED SUCCESS ${bad.message}`);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    bad.status = String(e?.status ?? "no-status");
    bad.message = msg.slice(0, 200);
    out(`invalid policy [${bad.name}] refused: status=${bad.status} message=${bad.message}`);
    if (!(e?.status === 400 || /400|invalid policy/i.test(msg))) {
      invalidFailures.push(`invalid policy "${bad.name}": unexpected error status=${bad.status} message=${msg.slice(0, 120)}`);
    }
  }
  await sleep(3_000);
}

out("");
out("== install the NZD policy: auto == hold == monthly == NZ$20.00 (the ONE-PAYMENT POT), daily_limit 1 (the minimum), no hold_ttl_secs ==");
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);
const failures: string[] = [...invalidFailures];
if (setp?.policy_set !== true) failures.push(`set-policy: expected policy_set true, got ${JSON.stringify(setp)}`);

const receipts: Receipt[] = [];
let midStatus: any = null;
let raiseStatus: any = null;
let raiseResult: any = null;
let dailyResult: any = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`tama check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: tama.apiKey,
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
  out(`tama ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
  if (res?.receipt) {
    out(`   receipt seq=${res.receipt.seq} prev=${String(res.receipt.prev_head).slice(0, 12)}… head=${String(res.receipt.head).slice(0, 12)}…`);
  } else {
    out(`   no receipt (${JSON.stringify(res?.reasons)} path)`);
  }
  return res;
}

async function ownerCheck(label: string, input: unknown): Promise<any> {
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
  out(`owner ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 18 (Tama, NZD ONE-PAYMENT POT: auto == hold == monthly == NZ$20.00, daily_limit 1, 5 categories, 5 allowed merchants) ==");
try {
  // One auto-band ALLOW == the whole pot.
  expect(
    "tama t-1 countdown groceries 2000 (NZ$20.00 == auto == hold == monthly → ALLOW auto_approve; the ONE-PAYMENT POT is spent)",
    await agentCheck("t-1 countdown groceries 2000 (== auto == hold == monthly: ALLOW auto_approve)", {
      amount_cents: 2000, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // Duplicate is evaluated before the monthly/daily caps: the pot is now full but the reason is duplicate.
  expect(
    "tama t-1 replay after the pot-filling ALLOW (duplicate checked before the caps)",
    await agentCheck("t-1 replay after the pot-filling ALLOW (duplicate_payment before caps)", {
      amount_cents: 2000, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-1",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // Pot full AND day 1/1 used: monthly_limit_exceeded wins (monthly evaluated before daily).
  expect(
    "tama t-2 paknsave food 2000 (pot full & day 1/1 exhausted: monthly reason first)",
    await agentCheck("t-2 paknsave food 2000 (pot full & day full: BLOCK monthly_limit_exceeded, not daily)", {
      amount_cents: 2000, currency: "NZD", merchant: "paknsave", category: "food", payment_id: "t-2",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    "tama t-3 paknsave food 1 (NZ$0.01 — pot full: BLOCK monthly_limit_exceeded)",
    await agentCheck("t-3 paknsave food 1 (NZ$0.01 — pot full: BLOCK monthly_limit_exceeded)", {
      amount_cents: 1, currency: "NZD", merchant: "paknsave", category: "food", payment_id: "t-3",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  // Ceiling is evaluated before the pot: one cent over the ceiling.
  expect(
    "tama t-4 countdown groceries 2001 (1 cent over the ceiling and pot full: ceiling reason first)",
    await agentCheck("t-4 countdown groceries 2001 (ceiling before pot: BLOCK amount_above_hold_limit)", {
      amount_cents: 2001, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-4",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "tama t-5 countdown groceries 2000 GBP (currency mismatch on an NZD pot)",
    await agentCheck("t-5 countdown groceries 2000 GBP (currency mismatch)", {
      amount_cents: 2000, currency: "GBP", merchant: "countdown", category: "groceries", payment_id: "t-5",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "tama t-6 kfc food 500 (not on the allowlist)",
    await agentCheck("t-6 kfc food 500 (not on the allowlist)", {
      amount_cents: 500, currency: "NZD", merchant: "kfc", category: "food", payment_id: "t-6",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "tama t-7 casino food 500 (blocked merchant)",
    await agentCheck("t-7 casino food 500 (blocked merchant)", {
      amount_cents: 500, currency: "NZD", merchant: "casino", category: "food", payment_id: "t-7",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "tama t-8 countdown fuel 500 (category not allowed)",
    await agentCheck("t-8 countdown fuel 500 (category not allowed)", {
      amount_cents: 500, currency: "NZD", merchant: "countdown", category: "fuel", payment_id: "t-8",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );

  // The guardian's own payment obeys the same one-payment pot.
  expect(
    "owner o-1 countdown groceries 100 (guardian's own payment against the spent NZ$20.00 pot)",
    await ownerCheck("o-1 countdown groceries 100 (guardian's own payment: BLOCK monthly_limit_exceeded)", {
      amount_cents: 100, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "o-1",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );

  midStatus = await ownerCall("status after the one-payment pot", "status", {});
  out(`status after t-1..t-8 + o-1: spent=${midStatus?.spent_cents} txn_count=${midStatus?.txn_count} day_txn_count=${midStatus?.day_txn_count} monthly_remaining=${midStatus?.monthly_remaining_cents} chain.seq=${midStatus?.chain?.seq} daily_limit=${midStatus?.policy?.daily_limit}`);
  if (midStatus?.spent_cents !== 2000) failures.push(`mid-run status spent_cents: expected 2000, got ${midStatus?.spent_cents}`);
  if (midStatus?.txn_count !== 1) failures.push(`mid-run status txn_count: expected 1, got ${midStatus?.txn_count}`);
  if (midStatus?.day_txn_count !== 1) failures.push(`mid-run status day_txn_count: expected 1, got ${midStatus?.day_txn_count}`);
  if (midStatus?.monthly_remaining_cents !== 0) failures.push(`mid-run status monthly_remaining_cents: expected 0, got ${midStatus?.monthly_remaining_cents}`);
  if (midStatus?.chain?.seq !== 10) failures.push(`mid-run status chain.seq: expected 10, got ${midStatus?.chain?.seq}`);
  if (midStatus?.policy?.daily_limit !== DAILY) failures.push(`mid-run status policy.daily_limit: expected ${DAILY}, got ${JSON.stringify(midStatus?.policy?.daily_limit)}`);
  if (midStatus?.policy?.auto_approve_cents !== AUTO) failures.push(`mid-run status policy.auto_approve_cents: expected ${AUTO}, got ${JSON.stringify(midStatus?.policy?.auto_approve_cents)}`);
} catch (e: any) {
  failures.push(`agent call failed (phase A): ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== mid-run set-policy monthly-limit raise: 2000 → 4000 (NZ$20 → NZ$40), NO forget — spent stays 2000, room 0 → 2000; the day is still 1/1 ==");
try {
  raiseResult = await ownerCall("set-policy raise monthly", "set-policy", policyRaise);
  out(`set-policy (raise): ${JSON.stringify(raiseResult)}`);
  if (raiseResult?.policy_set !== true) failures.push(`set-policy raise: expected policy_set true, got ${JSON.stringify(raiseResult)}`);
  raiseStatus = await ownerCall("status after the raise", "status", {});
  out(`status after raise: spent=${raiseStatus?.spent_cents} monthly_remaining=${raiseStatus?.monthly_remaining_cents} txn_count=${raiseStatus?.txn_count} chain.seq=${raiseStatus?.chain?.seq} monthly_limit=${raiseStatus?.policy?.monthly_limit_cents} daily_limit=${raiseStatus?.policy?.daily_limit}`);
  if (raiseStatus?.spent_cents !== 2000) failures.push(`raise status spent_cents: expected 2000, got ${raiseStatus?.spent_cents}`);
  if (raiseStatus?.monthly_remaining_cents !== 2000) failures.push(`raise status monthly_remaining_cents: expected 2000, got ${raiseStatus?.monthly_remaining_cents}`);
  if (raiseStatus?.chain?.seq !== 10) failures.push(`raise status chain.seq: expected 10, got ${raiseStatus?.chain?.seq}`);
  if (raiseStatus?.policy?.monthly_limit_cents !== MONTHLY_RAISED) failures.push(`raise status policy.monthly_limit_cents: expected ${MONTHLY_RAISED}, got ${JSON.stringify(raiseStatus?.policy?.monthly_limit_cents)}`);

  // Room remains (2000) but the day is used up (1/1): daily_limit_reached.
  expect(
    "tama t-9 countdown groceries 1 (room 2000, day 1/1: BLOCK daily_limit_reached — FIRST live daily_limit 1 cap)",
    await agentCheck("t-9 countdown groceries 1 (room 2000, day 1/1: BLOCK daily_limit_reached)", {
      amount_cents: 1, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-9",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
} catch (e: any) {
  failures.push(`agent call failed (phase B): ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== mid-run set-policy daily loosening: daily_limit 1 → 2, NO forget — the same NZ$20.00 auto-approves and fills the raised pot exactly ==");
try {
  dailyResult = await ownerCall("set-policy daily 2", "set-policy", policyDaily2);
  out(`set-policy (daily2): ${JSON.stringify(dailyResult)}`);
  if (dailyResult?.policy_set !== true) failures.push(`set-policy daily2: expected policy_set true, got ${JSON.stringify(dailyResult)}`);

  expect(
    "tama t-10 countdown groceries 2000 (≤ auto, day 2/2 → ALLOW auto_approve; spent 4000 == the raised monthly cap)",
    await agentCheck("t-10 countdown groceries 2000 (<= auto: ALLOW auto_approve; spent == 4000 == raised monthly)", {
      amount_cents: 2000, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "tama t-11 countdown groceries 1 (pot full again at the raised cap & day 2/2: monthly reason first)",
    await agentCheck("t-11 countdown groceries 1 (pot full at raised cap & day full: BLOCK monthly_limit_exceeded)", {
      amount_cents: 1, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "t-11",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    "owner o-2 countdown groceries 100 (guardian's own payment against the spent NZ$40.00 pot)",
    await ownerCheck("o-2 countdown groceries 100 (guardian's own payment: BLOCK monthly_limit_exceeded)", {
      amount_cents: 100, currency: "NZD", merchant: "countdown", category: "groceries", payment_id: "o-2",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
} catch (e: any) {
  failures.push(`agent call failed (phase C): ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== status (owner) + chain verification ==");
let st: any;
try {
  st = await t3n.executeAndDecode({ contract_id: contractName, contract_version: version, function_name: "status", input: {} });
  out(`status: ${JSON.stringify(st)}`);
  out(`status.policy (JSON — auto == hold == 2000, monthly 4000 after the raise, daily_limit 2 after the loosening): ${JSON.stringify(st?.policy)}`);
} catch (e: any) {
  out(`status err: ${String(e?.message ?? e).slice(0, 200)}`);
  failures.push("status failed");
}

const chain = verifyChain(receipts);
out(`receipt chain (${receipts.length} receipts): ${chain.ok ? "VERIFIED" : "FAILED"} — ${chain.detail}`);
if (!chain.ok) failures.push(`chain: ${chain.detail}`);
if (receipts.length !== EXPECTED_RECEIPTS) failures.push(`expected ${EXPECTED_RECEIPTS} receipts, got ${receipts.length}`);
const tally = { ALLOW: 0, HOLD: 0, BLOCK: 0 } as Record<string, number>;
for (const r of receipts) tally[r.verdict] = (tally[r.verdict] ?? 0) + 1;
out(`verdict tally: ALLOW ${tally.ALLOW} / HOLD ${tally.HOLD} / BLOCK ${tally.BLOCK}`);
if (tally.ALLOW !== 2 || tally.HOLD !== 0 || tally.BLOCK !== 12) {
  failures.push(`verdict tally: expected 2/0/12, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
const lastAt = receipts.length > 0 ? receipts[receipts.length - 1].at : 0;
const expDay = lastAt ? new Date(lastAt * 1000).toISOString().slice(0, 10) : "";
if (st && st.chain?.seq !== EXPECTED_RECEIPTS) failures.push(`status chain.seq: expected ${EXPECTED_RECEIPTS}, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== MONTHLY_RAISED) failures.push(`status spent_cents: expected ${MONTHLY_RAISED}, got ${st.spent_cents}`);
if (st && st.txn_count !== 2) failures.push(`status txn_count: expected 2, got ${st.txn_count}`);
if (st && st.day_txn_count !== 2) failures.push(`status day_txn_count: expected 2, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.day !== expDay) failures.push(`status day: expected ${expDay}, got ${st.day}`);
if (st && st.policy?.currency !== "NZD") failures.push(`status policy.currency: expected NZD, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== AUTO) failures.push(`status policy.auto_approve_cents: expected ${AUTO}, got ${JSON.stringify(st.policy?.auto_approve_cents)}`);
if (st && st.policy?.hold_limit_cents !== HOLD_LIMIT) failures.push(`status policy.hold_limit_cents: expected ${HOLD_LIMIT}, got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== MONTHLY_RAISED) failures.push(`status policy.monthly_limit_cents: expected ${MONTHLY_RAISED}, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.daily_limit !== DAILY_RAISED) failures.push(`status policy.daily_limit: expected ${DAILY_RAISED}, got ${JSON.stringify(st.policy?.daily_limit)}`);
if (st && st.policy?.auto_approve_cents !== st.policy?.hold_limit_cents) failures.push("status policy: expected auto_approve_cents == hold_limit_cents (empty hold band)");
if (st && st.has_policy !== true) failures.push("status has_policy: expected true");
out(`expected day: ${expDay}`);
out(`local head: ${localHead}`);

let endBalanceStr = "";
try {
  const bal: any = await t3n.getBalance();
  endBalanceStr = formatTokens(bal.available);
  out(`tenant balance available: ${endBalanceStr}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD18: ALL OK" : `HOUSEHOLD18 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step27_household18_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step27_household18_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent20Did: tama.did,
      agent20Name: AGENT20_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      policyRaise,
      policyDaily2,
      funding: {
        tama: { credits: state.credits_tama, seq: state.funding_seq_tama },
      },
      balances: { beforeFunding: beforeBalanceStr, afterFunding: afterFundStr, end: endBalanceStr },
      invalidPolicies,
      raiseResult: raiseResult ?? null,
      dailyResult: dailyResult ?? null,
      midStatus: midStatus ?? null,
      raiseStatus: raiseStatus ?? null,
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent20Did = tama.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
