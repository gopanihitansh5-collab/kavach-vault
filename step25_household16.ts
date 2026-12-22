/**
 * Step 25 — household 16: MARCO'S ZURICH APPRENTICESHIP POT — the FIRST CHF policy (ninth currency:
 * GBP, INR, EUR, USD, AUD, CAD, JPY, SGD, CHF) and the FIRST live policy with an EMPTY HOLD BAND:
 * `auto_approve_cents == hold_limit_cents` (CHF 50.00). The contract's hold band is
 * `auto < amount <= hold_limit`; when the two lines coincide the band is empty, so NO amount can
 * ever be held: ≤ CHF 50.00 auto-approves, > CHF 50.00 is a straight BLOCK
 * `amount_above_hold_limit`. Not one HOLD receipt exists in this run.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step25_household16.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,000 credits from the tenant balance,
 * frees a delegatee slot on the tenant's member-delegation document (full at 10 unique delegatees
 * after step 24) by retiring ALL grant rows of household 10's agent (T3N_AGENT12_DID, Kavach Guard
 * — Léa; its 15 receipts stay pinned), grants the new agent `pausevault::check-payment` v0.1.1
 * only, resets the vault (`forget`), proves the 7-day MAX `hold_ttl_secs` boundary at `set-policy`
 * (604,801 refused with a field-naming contract error, then 604,800 accepted), installs the CHF
 * policy (`contract/examples/policy_zurich_chf.json`: currency CHF, auto_approve_cents 5000 ==
 * hold_limit_cents 5000 (NO hold band), CHF 100.00 monthly pot, 6 payments/day, categories
 * groceries/food/transport/books/clothing, allowed merchants migros/coop/sbb/zurich-transit/manor,
 * blocked casino/crypto-exchange/gift-cards/manor — `manor` is DELIBERATELY on both lists so the
 * run proves the deny list wins over the allow list, hold_ttl_secs 604800 = the MAXIMUM), then runs
 * fifteen live checks against the vault:
 *   marco m-1 migros groceries 5000 (CHF 50.00 == auto == hold line)  ALLOW auto_approve
 *        ^ FIRST collapsed auto/hold line: the boundary amount is in the auto band
 *   marco m-1 replay                                                  BLOCK duplicate_payment
 *   marco m-2 coop food 5001 (CHF 50.01 — 1 rappen over the line)     BLOCK amount_above_hold_limit
 *        ^ FIRST proof the hold band is EMPTY: 1 rappen over auto is a BLOCK, not a HOLD
 *   marco m-3 coop food 5001 guardian_approved=true (agent)           BLOCK amount_above_hold_limit
 *        ^ a claimed approval cannot bypass the ceiling
 *   marco m-4 coop food 1 (CHF 0.01 — the smallest valid payment)     ALLOW auto_approve
 *        ^ mirror of household 15: there S$0.01 was HELD, here CHF 0.01 auto-approves
 *   marco m-5 sbb transport 1499 guardian_approved=true (auto band)   ALLOW auto_approve
 *        ^ FIRST live proof `guardian_approved` is ignored in the auto band — it settles holds only
 *   marco m-6 manor clothing 1000 (on BOTH allowed + blocked lists)   BLOCK merchant_blocked
 *        ^ FIRST live proof the deny list wins over the allow list
 *   marco m-7 casino food 500                                         BLOCK merchant_blocked
 *   marco m-8 migros crypto 500                                       BLOCK category_not_allowed
 *   marco m-9 migros groceries 500 GBP                                BLOCK currency_mismatch
 *   marco m-10 lidl groceries 500 (not on the allowlist)              BLOCK merchant_not_allowed
 *   (owner status mid-run: spent 6500, txn 3, day 3, remaining 3500, chain seq 11)
 *   marco m-11 migros groceries 3501 (remaining 3500 + 1 rappen)      BLOCK monthly_limit_exceeded
 *   marco m-12 sbb transport 3500 (== the CHF 35.00 remaining)        ALLOW auto_approve → spent == CHF 100.00
 *   marco m-13 migros groceries 1 (cap + CHF 0.01)                    BLOCK monthly_limit_exceeded
 *   owner o-1 coop food 500 (the guardian's own payment, pot empty)   BLOCK monthly_limit_exceeded
 *
 * Writes: proof/step25_household16_run.log, proof/step25_household16_state.json
 * Idempotent: existing T3N_AGENT18_DID is reused; funding is recorded in .step25_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step25_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT18_NAME = "Kavach Guard — Marco";
const AGENT_CREDITS = 5000;
const POLICY_FILE = `${REPO}/contract/examples/policy_zurich_chf.json`;
const EXPECTED_RECEIPTS = 15;
const MAX_TTL_SECS = 604800;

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
out("== Step 25 — household 16: Marco's Zurich apprenticeship pot, one agent (Kavach Guard — Marco), first CHF policy, FIRST live policy with an EMPTY HOLD BAND (auto_approve_cents == hold_limit_cents — no amount can ever be held), first deny-wins-over-allow proof, 7-day MAX hold TTL boundary == ");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 16.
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

const marco = await ensureAgent("T3N_AGENT18_DID", "T3N_AGENT18_API_KEY", "T3N_AGENT18_KEY_ID", AGENT18_NAME);
if (!marco.apiKey) throw new Error("missing marco API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
const beforeBalanceStr = formatTokens(beforeBalance.available);
out(`tenant balance before: ${beforeBalanceStr}`);
if (!state.funded_marco) {
  const seq: any = await t3n.fundAgent(marco.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 16 (Marco, CHF apprenticeship pot) agent credit — 14 delegated checks",
  });
  state.funded_marco = true;
  state.funding_seq_marco = seq?.seqNo ?? seq;
  state.credits_marco = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to marco ${marco.did} (seq ${state.funding_seq_marco})`);
} else {
  out(`already funded ${state.credits_marco} credits to marco (seq ${state.funding_seq_marco})`);
}
const afterFund: any = await t3n.getBalance();
const afterFundStr = formatTokens(afterFund.available);
out(`tenant balance after funding: ${afterFundStr}`);

// 3. Delegation: the Marco agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents 1, 7, 8,
// 11–17). Free ONE slot by retiring ALL grant rows of household 10's agent (T3N_AGENT12_DID, Kavach
// Guard — Léa): its 15 receipts stay pinned, and every code Léa proved is re-proved by later
// households.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(marco.did)) {
    out(`grant already present: Marco → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT12_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT12_DID in runtime env (expected household 10's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 10's agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 10's agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 10's agent (Léa, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: marco.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Marco → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget), reject the 7-day-MAX + 1 s TTL, install the CHF policy.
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
if (policy.daily_limit !== 6) throw new Error("Zurich policy must set daily_limit 6");
if (policy.hold_ttl_secs !== MAX_TTL_SECS) throw new Error("Zurich policy must set hold_ttl_secs to the 7-day maximum (604800)");
if (policy.currency !== "CHF") throw new Error("Zurich policy must be CHF");
if (policy.auto_approve_cents !== policy.hold_limit_cents) throw new Error("Zurich policy must collapse auto and hold lines (empty hold band)");
if (policy.auto_approve_cents !== 5000 || policy.hold_limit_cents !== 5000) throw new Error("Zurich policy must set auto == hold == 5000");
if (!(policy.allowed_merchants ?? []).includes("manor") || !(policy.blocked_merchants ?? []).includes("manor")) {
  throw new Error("Zurich policy must put manor on BOTH the allow and the deny list (deny-wins proof)");
}
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);

out("");
out("== invalid policy at set-policy: hold_ttl_secs 604801 = the 7-day MAX + 1 s (expect HTTP 400; nothing stored) ==");
const invalidPolicies: { name: string; policy: any; status: string; message: string }[] = [
  { name: "hold_ttl_secs 604801 above the 604800 s (7-day) maximum", policy: { ...policy, hold_ttl_secs: MAX_TTL_SECS + 1 }, status: "", message: "" },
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
out("== install the CHF policy (auto == hold == CHF 50.00 — EMPTY HOLD BAND; hold_ttl_secs 604800 = the 7-day MAX; manor on both lists) ==");
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);
const failures: string[] = [...invalidFailures];
if (setp?.policy_set !== true) failures.push(`set-policy: expected policy_set true, got ${JSON.stringify(setp)}`);

out("");
out("== invalid payment input: amount_cents 0 (expect HTTP 400 refusal; no receipt, no ledger movement) ==");
const invalidPayments: { name: string; input: any; status: string; message: string }[] = [
  { name: "amount_cents 0", input: { amount_cents: 0, currency: "CHF", merchant: "migros", category: "groceries", payment_id: "bad-1" }, status: "", message: "" },
];
for (const bad of invalidPayments) {
  try {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: marco.apiKey,
      request: {
        contract_id: contractName,
        contract_version: version,
        function_name: "check-payment",
        pii_did: tenantDid,
        input: bad.input,
      },
    });
    bad.status = "UNEXPECTED_SUCCESS";
    bad.message = JSON.stringify(r).slice(0, 160);
    failures.push(`invalid payment "${bad.name}": expected an error but the call succeeded`);
    out(`invalid payment [${bad.name}]: UNEXPECTED SUCCESS ${bad.message}`);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    bad.status = String(e?.status ?? "no-status");
    bad.message = msg.slice(0, 200);
    out(`invalid payment [${bad.name}] refused: status=${bad.status} message=${bad.message}`);
    if (!(e?.status === 400 || /400/.test(msg))) {
      failures.push(`invalid payment "${bad.name}": unexpected error status=${bad.status} message=${msg.slice(0, 120)}`);
    }
  }
  await sleep(3_000);
}

const receipts: Receipt[] = [];
let midStatus: any = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`marco check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: marco.apiKey,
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
  out(`marco ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 16 (Marco, CHF 100 Zurich apprenticeship pot, CHF, auto == hold == CHF 50.00 — EMPTY HOLD BAND, 6/day, 7-day MAX hold TTL) ==");
try {
  // FIRST collapsed auto/hold line: amount == auto_approve_cents == hold_limit_cents (CHF 50.00).
  // evaluate() checks `amount <= auto_approve_cents` first, so the boundary amount auto-approves.
  expect(
    "marco m-1 migros groceries 5000 (CHF 50.00 == the collapsed auto/hold line)",
    await agentCheck("m-1 migros groceries 5000 (== CHF 50.00 auto == hold line: ALLOW)", {
      amount_cents: 5000, currency: "CHF", merchant: "migros", category: "groceries", payment_id: "m-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "marco m-1 replay after approval (duplicate)",
    await agentCheck("m-1 replay after approval (duplicate)", {
      amount_cents: 5000, currency: "CHF", merchant: "migros", category: "groceries", payment_id: "m-1",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // FIRST proof the hold band is EMPTY: the hold band is auto < amount <= hold_limit; with
  // auto == hold_limit there is no such amount. One rappen over the line is a hard BLOCK, not a HOLD.
  expect(
    "marco m-2 coop food 5001 (CHF 50.01 — 1 rappen over the collapsed line: BLOCK, not HOLD)",
    await agentCheck("m-2 coop food 5001 (1 rappen over the line: BLOCK — hold band empty)", {
      amount_cents: 5001, currency: "CHF", merchant: "coop", category: "food", payment_id: "m-2",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "marco m-3 coop food 5001 guardian_approved=true (an agent's claimed approval cannot bypass the ceiling)",
    await agentCheck("m-3 coop food 5001 guardian_approved=true (claimed approval: BLOCK)", {
      amount_cents: 5001, currency: "CHF", merchant: "coop", category: "food", payment_id: "m-3", guardian_approved: true,
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );

  // Mirror of household 15: there the smallest valid payment (S$0.01) was HELD because the auto band
  // was empty; here the auto band spans the whole valid range ≤ CHF 50.00, so CHF 0.01 auto-approves.
  expect(
    "marco m-4 coop food 1 (CHF 0.01 — the smallest valid payment auto-approves)",
    await agentCheck("m-4 coop food 1 (CHF 0.01 smallest valid payment: ALLOW)", {
      amount_cents: 1, currency: "CHF", merchant: "coop", category: "food", payment_id: "m-4",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // FIRST live proof `guardian_approved` is ignored in the auto band: the flag only settles a hold;
  // with no hold band it changes nothing — still ALLOW auto_approve.
  expect(
    "marco m-5 sbb transport 1499 guardian_approved=true (auto band: flag ignored → ALLOW auto_approve)",
    await agentCheck("m-5 sbb transport 1499 guardian_approved=true (flag ignored: ALLOW auto_approve)", {
      amount_cents: 1499, currency: "CHF", merchant: "sbb", category: "transport", payment_id: "m-5", guardian_approved: true,
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // FIRST live proof the deny list wins over the allow list: `manor` is on allowed_merchants AND
  // blocked_merchants; evaluate() checks blocked_merchants first.
  expect(
    "marco m-6 manor clothing 1000 (on BOTH the allow list and the deny list → merchant_blocked)",
    await agentCheck("m-6 manor clothing 1000 (deny-wins overlap: BLOCK merchant_blocked)", {
      amount_cents: 1000, currency: "CHF", merchant: "manor", category: "clothing", payment_id: "m-6",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );

  expect(
    "marco m-7 casino food 500 (blocked merchant)",
    await agentCheck("m-7 casino food 500 (blocked merchant)", {
      amount_cents: 500, currency: "CHF", merchant: "casino", category: "food", payment_id: "m-7",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "marco m-8 migros crypto 500 (category not allowed)",
    await agentCheck("m-8 migros crypto 500 (category not allowed)", {
      amount_cents: 500, currency: "CHF", merchant: "migros", category: "crypto", payment_id: "m-8",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "marco m-9 migros groceries 500 GBP (currency mismatch on a CHF pot)",
    await agentCheck("m-9 migros groceries 500 GBP (currency mismatch)", {
      amount_cents: 500, currency: "GBP", merchant: "migros", category: "groceries", payment_id: "m-9",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "marco m-10 lidl groceries 500 (not on the allowlist)",
    await agentCheck("m-10 lidl groceries 500 (not on the allowlist)", {
      amount_cents: 500, currency: "CHF", merchant: "lidl", category: "groceries", payment_id: "m-10",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );

  // Monthly-cap boundary: spent is 5000 + 1 + 1499 = 6500 after m-1, m-4 and m-5; remaining 3500.
  midStatus = await ownerCall("status mid-run", "status", {});
  out(`status mid-run: spent=${midStatus?.spent_cents} txn_count=${midStatus?.txn_count} day_txn_count=${midStatus?.day_txn_count} monthly_remaining=${midStatus?.monthly_remaining_cents} chain.seq=${midStatus?.chain?.seq}`);
  const remaining = midStatus?.monthly_remaining_cents;
  if (midStatus?.spent_cents !== 6500) failures.push(`mid-run status spent_cents: expected 6500, got ${midStatus?.spent_cents}`);
  if (midStatus?.txn_count !== 3) failures.push(`mid-run status txn_count: expected 3, got ${midStatus?.txn_count}`);
  if (midStatus?.day_txn_count !== 3) failures.push(`mid-run status day_txn_count: expected 3, got ${midStatus?.day_txn_count}`);
  if (remaining !== 3500) failures.push(`mid-run status monthly_remaining_cents: expected 3500, got ${remaining}`);
  if (midStatus?.chain?.seq !== 11) failures.push(`mid-run status chain.seq: expected 11, got ${midStatus?.chain?.seq}`);

  const over = Number(remaining) + 1;
  expect(
    `marco m-11 migros groceries ${over} (monthly remaining ${remaining} + 1 rappen)`,
    await agentCheck(`m-11 migros groceries ${over} (monthly remaining + 1 rappen: BLOCK)`, {
      amount_cents: over, currency: "CHF", merchant: "migros", category: "groceries", payment_id: "m-11",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    `marco m-12 sbb transport ${remaining} (== the CHF ${(Number(remaining) / 100).toFixed(2)} monthly remaining)`,
    await agentCheck(`m-12 sbb transport ${remaining} (== monthly remaining: ALLOW, spent == CHF 100.00)`, {
      amount_cents: Number(remaining), currency: "CHF", merchant: "sbb", category: "transport", payment_id: "m-12",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "marco m-13 migros groceries 1 (cap + CHF 0.01: BLOCK monthly_limit_exceeded)",
    await agentCheck("m-13 migros groceries 1 (cap + CHF 0.01: BLOCK)", {
      amount_cents: 1, currency: "CHF", merchant: "migros", category: "groceries", payment_id: "m-13",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );

  // The guardian's own payment obeys the same exhausted pot.
  expect(
    "owner o-1 coop food 500 (guardian's own payment against the exhausted CHF 100.00 pot)",
    await ownerCheck("o-1 coop food 500 (guardian's own payment: BLOCK monthly_limit_exceeded)", {
      amount_cents: 500, currency: "CHF", merchant: "coop", category: "food", payment_id: "o-1",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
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
  out(`status.policy (JSON — auto_approve_cents == hold_limit_cents == 5000: EMPTY HOLD BAND; hold_ttl_secs 604800 = the 7-day MAX): ${JSON.stringify(st?.policy)}`);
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
if (tally.ALLOW !== 4 || tally.HOLD !== 0 || tally.BLOCK !== 11) {
  failures.push(`verdict tally: expected 4/0/11, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const holdReceipts = receipts.filter((r) => r.verdict === "HOLD").length;
out(`HOLD receipts: ${holdReceipts} (empty hold band policy: expected 0 — auto == hold, no amount can be held)`);
if (holdReceipts !== 0) failures.push(`empty hold band: expected 0 HOLD receipts, got ${holdReceipts}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
const lastAt = receipts.length > 0 ? receipts[receipts.length - 1].at : 0;
const expDay = lastAt ? new Date(lastAt * 1000).toISOString().slice(0, 10) : "";
if (st && st.chain?.seq !== EXPECTED_RECEIPTS) failures.push(`status chain.seq: expected ${EXPECTED_RECEIPTS}, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 10000) failures.push(`status spent_cents: expected 10000, got ${st.spent_cents}`);
if (st && st.txn_count !== 4) failures.push(`status txn_count: expected 4, got ${st.txn_count}`);
if (st && st.day_txn_count !== 4) failures.push(`status day_txn_count: expected 4, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.day !== expDay) failures.push(`status day: expected ${expDay}, got ${st.day}`);
if (st && st.policy?.currency !== "CHF") failures.push(`status policy.currency: expected CHF, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 5000) failures.push(`status policy.auto_approve_cents: expected 5000, got ${JSON.stringify(st.policy?.auto_approve_cents)}`);
if (st && st.policy?.hold_limit_cents !== 5000) failures.push(`status policy.hold_limit_cents: expected 5000, got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== 10000) failures.push(`status policy.monthly_limit_cents: expected 10000, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.daily_limit !== 6) failures.push(`status policy.daily_limit: expected 6, got ${JSON.stringify(st.policy?.daily_limit)}`);
if (st && st.policy?.hold_ttl_secs !== MAX_TTL_SECS) failures.push(`status policy.hold_ttl_secs: expected ${MAX_TTL_SECS}, got ${JSON.stringify(st.policy?.hold_ttl_secs)}`);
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

out(failures.length === 0 ? "HOUSEHOLD16: ALL OK" : `HOUSEHOLD16 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step25_household16_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step25_household16_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent18Did: marco.did,
      agent18Name: AGENT18_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        marco: { credits: state.credits_marco, seq: state.funding_seq_marco },
      },
      balances: { beforeFunding: beforeBalanceStr, afterFunding: afterFundStr, end: endBalanceStr },
      invalidPolicies,
      invalidPayments,
      midStatus: midStatus ?? null,
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent18Did = marco.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
