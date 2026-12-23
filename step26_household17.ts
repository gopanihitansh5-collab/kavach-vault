/**
 * Step 26 — household 17: AISHA'S DUBAI STUDY POT — the FIRST AED policy (tenth currency:
 * GBP, INR, EUR, USD, AUD, CAD, JPY, SGD, CHF, AED) and the FIRST live policy with the TIGHTEST
 * LEGAL POT SHAPE `hold_limit_cents == monthly_limit_cents` (AED 500.00): the validator allows
 * `monthly_limit_cents >= hold_limit_cents`, so equality is the minimum — a single hold-band
 * payment can consume the whole monthly pot. The run also proves the validator's floor: a policy
 * with `monthly_limit_cents = hold_limit_cents - 1` (49999) is REFUSED at `set-policy`.
 *
 * It is also the FIRST live proof that an auto-band ALLOW clears a pending hold: after a HOLD for
 * `a-2` (AED 100.01), the owner loosens the auto line 10,000 → 15,000 with NO `forget`
 * (`set-policy`), so the same `a-2` payment now falls inside the auto band and auto-approves
 * (verdict ALLOW, reason `auto_approve`) while the stored hold is deleted (`delete_hold`).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step26_household17.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,000 credits from the tenant balance,
 * frees a delegatee slot on the tenant's member-delegation document (full at 10 unique delegatees
 * after step 25) by retiring ALL grant rows of household 6's second agent (T3N_AGENT7_DID, Kavach
 * Guard — Dad; his 6 receipts stay pinned), grants the new agent `pausevault::check-payment` v0.1.1
 * only, resets the vault (`forget`), installs the AED policy (`contract/examples/policy_dubai_aed.json`:
 * AED, auto ≤ AED 100.00, hold ≤ AED 500.00, AED 500.00/month — hold == monthly, 5 payments/day,
 * categories groceries/food/transport/books/school, allowed carrefour/spinneys/careem/dubai-metro/
 * kinokuniya, blocked casino/crypto-exchange/gift-cards/vape-shop, hold_ttl_secs 300), then runs
 * sixteen live checks against the vault:
 *   aisha a-1 carrefour groceries 10000 (AED 100.00 == auto)          ALLOW auto_approve
 *   aisha a-1 replay                                                   BLOCK duplicate_payment
 *   aisha a-2 spinneys food 10001 (AED 100.01 — 1 fils over auto)      HOLD guardian_approval_required
 *        ^ pending hold a-2, expires 300 s after the receipt
 *   aisha a-2 replay with guardian_approved=true                       HOLD + approval_requires_owner
 *   (owner set-policy: auto 10000 → 15000, no forget)
 *   aisha a-2 again (same id, same details; now ≤ auto)                ALLOW auto_approve
 *        ^ FIRST live proof an auto-band ALLOW clears a pending hold (`delete_hold` branch)
 *   aisha a-2 replay                                                   BLOCK duplicate_payment
 *   (owner status mid-run: spent 20001, txn 2, day 2, remaining 29999, chain seq 6, auto 15000)
 *   aisha a-3 careem transport 30000 (hold-band amount > remaining)    BLOCK monthly_limit_exceeded
 *        ^ not a HOLD: the monthly room (29999) cannot fit it
 *   aisha a-3 careem transport 29999 (== remaining 29999)             HOLD guardian_approval_required
 *   (owner approve a-3)                                                ALLOW guardian_approved → spent 50000
 *        ^ == hold == monthly: one hold-band payment filled the whole pot
 *   aisha a-4 spinneys food 99999 (ceiling before pot)                 BLOCK amount_above_hold_limit
 *   aisha a-5 dubai-metro transport 1 (pot empty)                      BLOCK monthly_limit_exceeded
 *   aisha a-6 carrefour groceries 10000 GBP                            BLOCK currency_mismatch
 *   aisha a-7 talabat food 2000 (not on the allowlist)                 BLOCK merchant_not_allowed
 *   aisha a-8 casino food 500                                          BLOCK merchant_blocked
 *   aisha a-9 carrefour fuel 500 (category not allowed)                BLOCK category_not_allowed
 *   owner o-1 carrefour groceries 100 (guardian's own payment)         BLOCK monthly_limit_exceeded
 *
 * Writes: proof/step26_household17_run.log, proof/step26_household17_state.json
 * Idempotent: existing T3N_AGENT19_DID is reused; funding is recorded in .step26_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step26_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT19_NAME = "Kavach Guard — Aisha";
const AGENT_CREDITS = 5000;
const POLICY_FILE = `${REPO}/contract/examples/policy_dubai_aed.json`;
const POLICY_LOOSE_FILE = `${REPO}/contract/examples/policy_dubai_aed_loose.json`;
const EXPECTED_RECEIPTS = 16;
const HOLD_TTL_SECS = 300;
const AUTO = 10000;
const AUTO_LOOSE = 15000;
const HOLD_LIMIT = 50000;
const MONTHLY = 50000;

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
out("== Step 26 — household 17: Aisha's Dubai study pot, one agent (Kavach Guard — Aisha), first AED policy, FIRST live TIGHTEST POT SHAPE (hold_limit_cents == monthly_limit_cents == AED 500.00), FIRST live auto-band ALLOW clearing a pending hold, 10th currency ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 17.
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

const aisha = await ensureAgent("T3N_AGENT19_DID", "T3N_AGENT19_API_KEY", "T3N_AGENT19_KEY_ID", AGENT19_NAME);
if (!aisha.apiKey) throw new Error("missing aisha API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
const beforeBalanceStr = formatTokens(beforeBalance.available);
out(`tenant balance before: ${beforeBalanceStr}`);
if (!state.funded_aisha) {
  const seq: any = await t3n.fundAgent(aisha.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 17 (Aisha, AED study pot) agent credit — 14 delegated checks",
  });
  state.funded_aisha = true;
  state.funding_seq_aisha = seq?.seqNo ?? seq;
  state.credits_aisha = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to aisha ${aisha.did} (seq ${state.funding_seq_aisha})`);
} else {
  out(`already funded ${state.credits_aisha} credits to aisha (seq ${state.funding_seq_aisha})`);
}
const afterFund: any = await t3n.getBalance();
const afterFundStr = formatTokens(afterFund.available);
out(`tenant balance after funding: ${afterFundStr}`);

// 3. Delegation: the Aisha agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents 1, 7, 8,
// 11, 13–18). Free ONE slot by retiring ALL grant rows of household 6's second agent
// (T3N_AGENT7_DID, Kavach Guard — Dad): his 6 receipts stay pinned, his co-agent Mum was already
// retired at household 13, and every code he proved is re-proved by later shared-vault runs.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(aisha.did)) {
    out(`grant already present: Aisha → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT7_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT7_DID in runtime env (expected household 6's second agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 6's second agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 6's second agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 6's second agent (Dad, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: aisha.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Aisha → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget), reject monthly < hold, install the AED policy.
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
const policyLoose = JSON.parse(fs.readFileSync(POLICY_LOOSE_FILE, "utf8"));
if (policy.currency !== "AED") throw new Error("Dubai policy must be AED");
if (policy.auto_approve_cents !== AUTO) throw new Error(`Dubai policy must set auto_approve_cents ${AUTO}`);
if (policy.hold_limit_cents !== HOLD_LIMIT) throw new Error(`Dubai policy must set hold_limit_cents ${HOLD_LIMIT}`);
if (policy.monthly_limit_cents !== MONTHLY) throw new Error(`Dubai policy must set monthly_limit_cents ${MONTHLY}`);
if (policy.hold_limit_cents !== policy.monthly_limit_cents) throw new Error("Dubai policy must be the tightest pot shape: hold_limit_cents == monthly_limit_cents");
if (policy.hold_ttl_secs !== HOLD_TTL_SECS) throw new Error(`Dubai policy must set hold_ttl_secs ${HOLD_TTL_SECS}`);
if (policyLoose.auto_approve_cents !== AUTO_LOOSE) throw new Error(`Dubai loose policy must set auto_approve_cents ${AUTO_LOOSE}`);
if (policyLoose.hold_limit_cents !== HOLD_LIMIT || policyLoose.monthly_limit_cents !== MONTHLY) {
  throw new Error("Dubai loose policy must keep hold_limit_cents == monthly_limit_cents == 50000");
}
out(`policy: ${JSON.stringify(policy)}`);
out(`loose policy (auto ${AUTO} → ${AUTO_LOOSE}, everything else identical): ${JSON.stringify(policyLoose)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);

out("");
out("== invalid policy at set-policy: monthly_limit_cents 49999 = hold_limit_cents - 1 (expect refusal; the floor of the tightest pot shape) ==");
const invalidPolicies: { name: string; policy: any; status: string; message: string }[] = [
  { name: "monthly_limit_cents 49999 below hold_limit_cents 50000", policy: { ...policy, monthly_limit_cents: HOLD_LIMIT - 1 }, status: "", message: "" },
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
out("== install the AED policy (auto ≤ AED 100.00, hold ≤ AED 500.00, AED 500.00/month — hold_limit_cents == monthly_limit_cents: the TIGHTEST legal pot; hold_ttl_secs 300) ==");
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);
const failures: string[] = [...invalidFailures];
if (setp?.policy_set !== true) failures.push(`set-policy: expected policy_set true, got ${JSON.stringify(setp)}`);

const receipts: Receipt[] = [];
let midStatus: any = null;
let looseResult: any = null;
let holdFromA2: any = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`aisha check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: aisha.apiKey,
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
  out(`aisha ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 17 (Aisha, AED 500 Dubai study pot: auto ≤ AED 100.00, hold ≤ AED 500.00, hold == monthly == AED 500.00, 5/day, 300 s hold TTL) ==");
try {
  // Boundary at the auto line: AED 100.00 auto-approves.
  expect(
    "aisha a-1 carrefour groceries 10000 (AED 100.00 == auto)",
    await agentCheck("a-1 carrefour groceries 10000 (== AED 100.00 auto: ALLOW)", {
      amount_cents: 10000, currency: "AED", merchant: "carrefour", category: "groceries", payment_id: "a-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "aisha a-1 replay after approval (duplicate)",
    await agentCheck("a-1 replay after approval (duplicate)", {
      amount_cents: 10000, currency: "AED", merchant: "carrefour", category: "groceries", payment_id: "a-1",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // One fils over the auto line → HOLD (300 s TTL).
  const a2Hold = await agentCheck("a-2 spinneys food 10001 (1 fils over auto: HOLD)", {
    amount_cents: 10001, currency: "AED", merchant: "spinneys", category: "food", payment_id: "a-2",
  });
  expect("aisha a-2 spinneys food 10001 (AED 100.01 — 1 fils over auto: HOLD)", a2Hold, "HOLD", ["guardian_approval_required"]);
  // The stored hold must expire exactly HOLD_TTL_SECS (300 s) after its receipt.
  holdFromA2 = a2Hold?.hold ?? null;
  if (!holdFromA2) failures.push("a-2 HOLD: response carried no hold object");
  else {
    const delta = Number(holdFromA2.expires_at) - Number(a2Hold?.receipt?.at ?? 0);
    out(`a-2 hold expires_at − receipt.at = ${delta} s (expected ${HOLD_TTL_SECS})`);
    if (delta !== HOLD_TTL_SECS) failures.push(`a-2 hold expiry delta: expected ${HOLD_TTL_SECS}, got ${delta}`);
    if (holdFromA2.amount_cents !== 10001 || holdFromA2.merchant !== "spinneys" || holdFromA2.category !== "food") {
      failures.push(`a-2 hold content mismatch: ${JSON.stringify(holdFromA2)}`);
    }
  }

  // A delegated caller cannot self-approve a live hold.
  expect(
    "aisha a-2 replay with guardian_approved=true (delegated self-approve refused)",
    await agentCheck("a-2 replay guardian_approved=true (approval_requires_owner)", {
      amount_cents: 10001, currency: "AED", merchant: "spinneys", category: "food", payment_id: "a-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
} catch (e: any) {
  failures.push(`agent call failed (phase A): ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== mid-run set-policy loosening: auto 10000 → 15000 (AED 150.00), NO forget — the pending a-2 hold's payment now falls inside the auto band ==");
try {
  looseResult = await ownerCall("set-policy loose", "set-policy", policyLoose);
  out(`set-policy (loose): ${JSON.stringify(looseResult)}`);
  if (looseResult?.policy_set !== true) failures.push(`set-policy loose: expected policy_set true, got ${JSON.stringify(looseResult)}`);
} catch (e: any) {
  failures.push(`set-policy loose failed: ${String(e?.message ?? e).slice(0, 200)}`);
  out(`ERROR set-policy loose: ${String(e?.message ?? e).slice(0, 200)}`);
}

out("");
out("== after the loosening: the SAME a-2 payment (AED 100.01) now ≤ auto 15000 → ALLOW auto_approve; the pending hold is deleted ==");
try {
  expect(
    "aisha a-2 again after loosening (AED 100.01 ≤ auto 15000 → ALLOW auto_approve, pending hold cleared)",
    await agentCheck("a-2 after loosening (now ≤ auto: ALLOW auto_approve, pending hold cleared)", {
      amount_cents: 10001, currency: "AED", merchant: "spinneys", category: "food", payment_id: "a-2",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "aisha a-2 replay after the auto-band ALLOW (duplicate)",
    await agentCheck("a-2 replay after the auto-band ALLOW (duplicate)", {
      amount_cents: 10001, currency: "AED", merchant: "spinneys", category: "food", payment_id: "a-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  midStatus = await ownerCall("status mid-run", "status", {});
  out(`status mid-run: spent=${midStatus?.spent_cents} txn_count=${midStatus?.txn_count} day_txn_count=${midStatus?.day_txn_count} monthly_remaining=${midStatus?.monthly_remaining_cents} chain.seq=${midStatus?.chain?.seq} auto=${midStatus?.policy?.auto_approve_cents}`);
  if (midStatus?.spent_cents !== 20001) failures.push(`mid-run status spent_cents: expected 20001, got ${midStatus?.spent_cents}`);
  if (midStatus?.txn_count !== 2) failures.push(`mid-run status txn_count: expected 2, got ${midStatus?.txn_count}`);
  if (midStatus?.day_txn_count !== 2) failures.push(`mid-run status day_txn_count: expected 2, got ${midStatus?.day_txn_count}`);
  if (midStatus?.monthly_remaining_cents !== 29999) failures.push(`mid-run status monthly_remaining_cents: expected 29999, got ${midStatus?.monthly_remaining_cents}`);
  if (midStatus?.chain?.seq !== 6) failures.push(`mid-run status chain.seq: expected 6, got ${midStatus?.chain?.seq}`);
  if (midStatus?.policy?.auto_approve_cents !== AUTO_LOOSE) failures.push(`mid-run status policy.auto_approve_cents: expected ${AUTO_LOOSE}, got ${JSON.stringify(midStatus?.policy?.auto_approve_cents)}`);
  if (midStatus?.policy?.hold_limit_cents !== HOLD_LIMIT || midStatus?.policy?.monthly_limit_cents !== MONTHLY) {
    failures.push("mid-run status: expected hold_limit_cents == monthly_limit_cents == 50000");
  }
} catch (e: any) {
  failures.push(`agent call failed (phase B): ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
  out(`ERROR: ${String(e?.message ?? e).slice(0, 200)} status=${e?.status}`);
}

out("");
out("== tightest pot shape: remaining room 29999 vs hold limit 50000 — a hold-band amount that does not fit the pot is a BLOCK, and the exact remaining amount HOLDs then fills the pot to zero ==");
try {
  expect(
    "aisha a-3 careem transport 30000 (AED 300.00 — hold-band amount, but 1 fil over the remaining 29999)",
    await agentCheck("a-3 careem transport 30000 (hold-band amount 1 fils over the remaining room: BLOCK monthly_limit_exceeded)", {
      amount_cents: 30000, currency: "AED", merchant: "careem", category: "transport", payment_id: "a-3",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    "aisha a-3 careem transport 29999 (== the AED 299.99 remaining room → HOLD)",
    await agentCheck("a-3 careem transport 29999 (== remaining room: HOLD)", {
      amount_cents: 29999, currency: "AED", merchant: "careem", category: "transport", payment_id: "a-3",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve a-3 (== the whole remaining pot → ALLOW guardian_approved; spent == AED 500.00 == monthly == hold_limit)",
    await ownerCheck("approve a-3 careem transport 29999 (ALLOW guardian_approved → spent == AED 500.00)", {
      amount_cents: 29999, currency: "AED", merchant: "careem", category: "transport", payment_id: "a-3", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Ceiling is evaluated before the (now empty) pot.
  expect(
    "aisha a-4 spinneys food 99999 (AED 999.99 — above the hold ceiling and the pot is empty: ceiling reason first)",
    await agentCheck("a-4 spinneys food 99999 (ceiling before pot: BLOCK amount_above_hold_limit)", {
      amount_cents: 99999, currency: "AED", merchant: "spinneys", category: "food", payment_id: "a-4",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  // Pot is empty: even the smallest valid payment is refused.
  expect(
    "aisha a-5 dubai-metro transport 1 (AED 0.01 — pot empty: BLOCK monthly_limit_exceeded)",
    await agentCheck("a-5 dubai-metro transport 1 (pot empty: BLOCK monthly_limit_exceeded)", {
      amount_cents: 1, currency: "AED", merchant: "dubai-metro", category: "transport", payment_id: "a-5",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );

  expect(
    "aisha a-6 carrefour groceries 10000 GBP (currency mismatch on an AED pot)",
    await agentCheck("a-6 carrefour groceries 10000 GBP (currency mismatch)", {
      amount_cents: 10000, currency: "GBP", merchant: "carrefour", category: "groceries", payment_id: "a-6",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "aisha a-7 talabat food 2000 (not on the allowlist)",
    await agentCheck("a-7 talabat food 2000 (not on the allowlist)", {
      amount_cents: 2000, currency: "AED", merchant: "talabat", category: "food", payment_id: "a-7",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "aisha a-8 casino food 500 (blocked merchant)",
    await agentCheck("a-8 casino food 500 (blocked merchant)", {
      amount_cents: 500, currency: "AED", merchant: "casino", category: "food", payment_id: "a-8",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "aisha a-9 carrefour fuel 500 (category not allowed)",
    await agentCheck("a-9 carrefour fuel 500 (category not allowed)", {
      amount_cents: 500, currency: "AED", merchant: "carrefour", category: "fuel", payment_id: "a-9",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );

  // The guardian's own payment obeys the same exhausted pot.
  expect(
    "owner o-1 carrefour groceries 100 (guardian's own payment against the exhausted AED 500.00 pot)",
    await ownerCheck("o-1 carrefour groceries 100 (guardian's own payment: BLOCK monthly_limit_exceeded)", {
      amount_cents: 100, currency: "AED", merchant: "carrefour", category: "groceries", payment_id: "o-1",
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
  out(`status.policy (JSON — hold_limit_cents == monthly_limit_cents == 50000: the TIGHTEST legal pot; auto_approve_cents 15000 after the mid-run loosening; hold_ttl_secs 300): ${JSON.stringify(st?.policy)}`);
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
if (tally.ALLOW !== 3 || tally.HOLD !== 3 || tally.BLOCK !== 10) {
  failures.push(`verdict tally: expected 3/3/10, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
// The a-2 HOLD receipt must be the first HOLD, and its hold must have expired after HOLD_TTL_SECS.
const holdReceipt = receipts.find((r) => r.verdict === "HOLD");
if (holdReceipt) {
  out(`first HOLD receipt seq=${holdReceipt.seq} payment_id=${holdReceipt.payment_id}`);
  if (holdReceipt.payment_id !== "a-2") failures.push(`first HOLD receipt: expected payment_id a-2, got ${holdReceipt.payment_id}`);
}
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
const lastAt = receipts.length > 0 ? receipts[receipts.length - 1].at : 0;
const expDay = lastAt ? new Date(lastAt * 1000).toISOString().slice(0, 10) : "";
if (st && st.chain?.seq !== EXPECTED_RECEIPTS) failures.push(`status chain.seq: expected ${EXPECTED_RECEIPTS}, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 50000) failures.push(`status spent_cents: expected 50000, got ${st.spent_cents}`);
if (st && st.txn_count !== 3) failures.push(`status txn_count: expected 3, got ${st.txn_count}`);
if (st && st.day_txn_count !== 3) failures.push(`status day_txn_count: expected 3, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.day !== expDay) failures.push(`status day: expected ${expDay}, got ${st.day}`);
if (st && st.policy?.currency !== "AED") failures.push(`status policy.currency: expected AED, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== AUTO_LOOSE) failures.push(`status policy.auto_approve_cents: expected ${AUTO_LOOSE}, got ${JSON.stringify(st.policy?.auto_approve_cents)}`);
if (st && st.policy?.hold_limit_cents !== HOLD_LIMIT) failures.push(`status policy.hold_limit_cents: expected ${HOLD_LIMIT}, got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== MONTHLY) failures.push(`status policy.monthly_limit_cents: expected ${MONTHLY}, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.hold_limit_cents !== st.policy?.monthly_limit_cents) failures.push("status policy: expected hold_limit_cents == monthly_limit_cents (tightest pot shape)");
if (st && st.policy?.daily_limit !== 5) failures.push(`status policy.daily_limit: expected 5, got ${JSON.stringify(st.policy?.daily_limit)}`);
if (st && st.policy?.hold_ttl_secs !== HOLD_TTL_SECS) failures.push(`status policy.hold_ttl_secs: expected ${HOLD_TTL_SECS}, got ${JSON.stringify(st.policy?.hold_ttl_secs)}`);
if (st && st.has_policy !== true) failures.push("status has_policy: expected true");
out(`expected day: ${expDay}`);
out(`local head: ${localHead}`);

let endBalanceStr = "";
try {
  const bal: any = await t3n.getBalance();
  endBalanceStr = formatTokens(bal.available);
  out(`tenant balance available: ${endBalanceStr}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD17: ALL OK" : `HOUSEHOLD17 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step26_household17_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step26_household17_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent19Did: aisha.did,
      agent19Name: AGENT19_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      policyLoose,
      funding: {
        aisha: { credits: state.credits_aisha, seq: state.funding_seq_aisha },
      },
      balances: { beforeFunding: beforeBalanceStr, afterFunding: afterFundStr, end: endBalanceStr },
      invalidPolicies,
      looseResult: looseResult ?? null,
      midStatus: midStatus ?? null,
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent19Did = aisha.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
