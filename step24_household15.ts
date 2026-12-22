/**
 * Step 24 — household 15: WEI'S SINGAPORE ALLOWANCE — the FIRST SGD policy (eighth currency:
 * GBP, INR, EUR, USD, AUD, CAD, JPY, SGD) and the FIRST live APPROVAL-ONLY policy:
 * `auto_approve_cents: 0`, so the auto-approval band is EMPTY. The smallest valid payment (S$0.01)
 * lands in HOLD — no agent charge can ever auto-approve; every ALLOW in the run is an explicit
 * owner approval. It is also the first live proof that the guardian's OWN payment is held when the
 * auto band is empty: the owner's own S$10 payment, sent without `guardian_approved`, opens a HOLD
 * instead of executing and only a second, explicit owner approval call settles it.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step24_household15.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 6,000 credits from the tenant balance,
 * frees a delegatee slot on the tenant's member-delegation document (full at 10 unique delegatees
 * after step 23) by retiring ALL grant rows of household 8's agent (T3N_AGENT10_DID, Kavach Guard
 * — Builder; its 17 receipts stay pinned), grants the new agent `pausevault::check-payment`
 * v0.1.1 only, resets the vault (`forget`), installs the SGD policy
 * (`contract/examples/policy_singapore_sgd.json`: currency SGD, auto_approve_cents 0 (APPROVAL-ONLY
 * — the auto band is empty), hold ≤ S$200, S$300 monthly pot, 8 payments/day, categories
 * groceries/food/transport/utilities/school, allowed merchants fairprice/sheng-siong/grab/kopitiam/
 * simplygo, blocked casino/crypto-exchange/gift-cards/bet365, hold_ttl_secs 60), then runs
 * twenty-three live checks against the vault:
 *   wei w-1 fairprice groceries 100 (S$1.00)                      HOLD  guardian_approval_required
 *        ^ FIRST approval-only proof: S$1.00 > auto line 0 → a hold, not an auto ALLOW
 *   wei w-1 guardian_approved=true (agent)                        HOLD  approval_requires_owner
 *   owner approve w-1 fairprice groceries 100                     ALLOW guardian_approved
 *   wei w-1 replay                                                BLOCK duplicate_payment
 *   wei w-2 kopitiam food 1 (S$0.01 — smallest valid amount)      HOLD  guardian_approval_required
 *   owner approve w-2 kopitiam food 1                             ALLOW guardian_approved
 *   wei w-3 grab transport 20000 (== S$200 hold line)             HOLD  guardian_approval_required
 *   owner approve w-3 amount 19999                                BLOCK hold_mismatch
 *   owner approve w-3 grab transport 20000                        ALLOW guardian_approved
 *   wei w-4 casino groceries 500                                  BLOCK merchant_blocked
 *   wei w-5 fairprice crypto 500                                  BLOCK category_not_allowed
 *   wei w-6 grab transport 500 GBP                                BLOCK currency_mismatch
 *   wei w-7 giant groceries 500 (not on allowlist)                BLOCK merchant_not_allowed
 *   wei w-8 fairprice groceries 20001 (hold line + 1 cent)        BLOCK amount_above_hold_limit
 *   wei (no payment_id) sheng-siong groceries 5000                HOLD  guardian_approval_required → mints hold-1
 *   wei hold-1 guardian_approved=true (agent)                     HOLD  approval_requires_owner
 *   owner approve hold-1 sheng-siong groceries 5000               ALLOW guardian_approved
 *   owner o-1 fairprice groceries 1000 (guardian's own payment)   HOLD  guardian_approval_required
 *        ^ FIRST live proof: with auto_approve_cents 0 the guardian's own payment is held too
 *   owner o-1 fairprice groceries 1000 guardian_approved=true     ALLOW guardian_approved
 *   wei w-9 fairprice groceries 3900 (monthly remaining 3,899 → +1 cent) BLOCK monthly_limit_exceeded
 *   wei w-10 grab transport 3899 (== the S$38.99 monthly remaining)      HOLD guardian_approval_required
 *   owner approve w-10 grab transport 3899                        ALLOW guardian_approved (spent == S$300.00)
 *   wei w-11 fairprice groceries 1 (cap + S$0.01)                 BLOCK monthly_limit_exceeded
 *
 * Writes: proof/step24_household15_run.log, proof/step24_household15_state.json
 * Idempotent: existing T3N_AGENT17_DID is reused; funding and the +6,000 re-run top-up are recorded
 * in .step24_state.json. (The first attempt of this script was aborted by a script-side mid-run
 * assertion that was off by S$10 — expected spent 25,101, actual 26,101; the contract was right.
 * The assertion was corrected and the run repeated; the recorded log is the clean second run.)
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step24_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT17_NAME = "Kavach Guard — Wei";
const AGENT_CREDITS = 6000;
const POLICY_FILE = `${REPO}/contract/examples/policy_singapore_sgd.json`;
const EXPECTED_RECEIPTS = 23;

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
out("== Step 24 — household 15: Wei's Singapore allowance, one agent (Kavach Guard — Wei), first SGD policy, FIRST live APPROVAL-ONLY policy (auto_approve_cents 0 — empty auto band, even S$0.01 is held), first live proof the guardian's own payment is held too, exact S$300 monthly-cap boundary ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 15.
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

const wei = await ensureAgent("T3N_AGENT17_DID", "T3N_AGENT17_API_KEY", "T3N_AGENT17_KEY_ID", AGENT17_NAME);
if (!wei.apiKey) throw new Error("missing wei API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
const beforeBalanceStr = formatTokens(beforeBalance.available);
out(`tenant balance before: ${beforeBalanceStr}`);
if (!state.funded_wei) {
  const seq: any = await t3n.fundAgent(wei.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 15 (Wei, SGD approval-only Singapore allowance) agent credit — 15 delegated checks",
  });
  state.funded_wei = true;
  state.funding_seq_wei = seq?.seqNo ?? seq;
  state.credits_wei = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to wei ${wei.did} (seq ${state.funding_seq_wei})`);
} else {
  out(`already funded ${state.credits_wei} credits to wei (seq ${state.funding_seq_wei})`);
}
const afterFund: any = await t3n.getBalance();
const afterFundStr = formatTokens(afterFund.available);
out(`tenant balance after funding: ${afterFundStr}`);

// 2b. Top-up before the clean re-run: the first attempt spent 4,500 credits (15 delegated checks)
// and was then aborted by a script-side mid-run assertion that was off by S$10 (expected spent
// 25,101, actual 26,101 — the contract was right); +6,000 credits funds the second, clean run.
const TOPUP_CREDITS = 6000;
if (state.funded_wei && !state.topup_wei) {
  const seq: any = await t3n.fundAgent(wei.did, toBaseUnits(TOPUP_CREDITS), {
    note: "Kavach household 15 (Wei) agent credit top-up for the clean re-run after a script-side assertion fix",
  });
  state.topup_wei = true;
  state.topup_seq_wei = seq?.seqNo ?? seq;
  state.topup_credits_wei = TOPUP_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`top-up ${TOPUP_CREDITS} credits to wei ${wei.did} (seq ${state.topup_seq_wei})`);
} else if (state.topup_wei) {
  out(`already topped up ${state.topup_credits_wei} credits to wei (seq ${state.topup_seq_wei})`);
}

// 3. Delegation: the Wei agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents 1, 7, 8,
// 10–16). Free ONE slot by retiring ALL grant rows of household 8's agent (T3N_AGENT10_DID, Kavach
// Guard — Builder): its 17 receipts stay pinned, and every code Builder proved is re-proved by
// later households.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(wei.did)) {
    out(`grant already present: Wei → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT10_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT10_DID in runtime env (expected household 8's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 8's agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 8's agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 8's agent (Builder, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: wei.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Wei → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget) and install the SGD approval-only policy.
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
if (policy.daily_limit !== 8) throw new Error("Singapore policy must set daily_limit 8");
if (policy.hold_ttl_secs !== 60) throw new Error("Singapore policy must set hold_ttl_secs 60");
if (policy.currency !== "SGD") throw new Error("Singapore policy must be SGD");
if (policy.auto_approve_cents !== 0) throw new Error("Singapore policy must be APPROVAL-ONLY (auto_approve_cents 0)");
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);

out("");
out("== install the SGD approval-only policy (auto_approve_cents 0 — the auto band is empty) ==");
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);
const failures: string[] = [];
if (setp?.policy_set !== true) failures.push(`set-policy: expected policy_set true, got ${JSON.stringify(setp)}`);

const receipts: Receipt[] = [];
let midStatus: any = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`wei check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: wei.apiKey,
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
  out(`wei ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 15 (Wei, S$300 Singapore allowance, SGD, APPROVAL-ONLY auto_approve_cents 0, 8/day, 60 s hold TTL) ==");
try {
  // FIRST live approval-only proof: the auto band is EMPTY (auto_approve_cents = 0), so a S$1.00
  // payment cannot auto-approve — it opens a hold. No agent check in this run can ALLOW.
  expect(
    "wei w-1 fairprice groceries 100 (S$1.00 — approval-only: auto band empty → HOLD)",
    await agentCheck("w-1 fairprice groceries 100 (S$1.00 — approval-only: HOLD)", {
      amount_cents: 100, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-1",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "wei w-1 guardian_approved=true (agent cannot self-approve)",
    await agentCheck("w-1 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 100, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-1", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve w-1 fairprice groceries 100",
    await ownerCheck("approve w-1 fairprice groceries 100", {
      amount_cents: 100, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "wei w-1 replay after approval (duplicate)",
    await agentCheck("w-1 replay after approval (duplicate)", {
      amount_cents: 100, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-1",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // The smallest amount a payment can carry is 1 minor unit (S$0.01). With auto_approve_cents = 0
  // even that is held: there is no auto-approval band at all.
  expect(
    "wei w-2 kopitiam food 1 (S$0.01 — the smallest valid payment is still held)",
    await agentCheck("w-2 kopitiam food 1 (S$0.01 — smallest valid payment: HOLD)", {
      amount_cents: 1, currency: "SGD", merchant: "kopitiam", category: "food", payment_id: "w-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve w-2 kopitiam food 1",
    await ownerCheck("approve w-2 kopitiam food 1", {
      amount_cents: 1, currency: "SGD", merchant: "kopitiam", category: "food", payment_id: "w-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Hold-line boundary: S$200.00 == hold_limit_cents → HOLD; a mismatched owner approval is refused
  // and does not consume the hold; the exact hold then approves.
  expect(
    "wei w-3 grab transport 20000 (== the S$200 hold line)",
    await agentCheck("w-3 grab transport 20000 (== S$200 hold line: HOLD)", {
      amount_cents: 20000, currency: "SGD", merchant: "grab", category: "transport", payment_id: "w-3",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve w-3 amount 19999 (hold mismatch)",
    await ownerCheck("approve w-3 amount 19999 (hold mismatch)", {
      amount_cents: 19999, currency: "SGD", merchant: "grab", category: "transport", payment_id: "w-3", guardian_approved: true,
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "owner approve w-3 grab transport 20000",
    await ownerCheck("approve w-3 grab transport 20000", {
      amount_cents: 20000, currency: "SGD", merchant: "grab", category: "transport", payment_id: "w-3", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Hard policy blocks (each precedes the amount bands).
  expect(
    "wei w-4 casino groceries 500 (blocked merchant)",
    await agentCheck("w-4 casino groceries 500 (blocked merchant)", {
      amount_cents: 500, currency: "SGD", merchant: "casino", category: "groceries", payment_id: "w-4",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "wei w-5 fairprice crypto 500 (category not allowed)",
    await agentCheck("w-5 fairprice crypto 500 (category not allowed)", {
      amount_cents: 500, currency: "SGD", merchant: "fairprice", category: "crypto", payment_id: "w-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "wei w-6 grab transport 500 GBP (currency mismatch on an SGD pot)",
    await agentCheck("w-6 grab transport 500 GBP (currency mismatch)", {
      amount_cents: 500, currency: "GBP", merchant: "grab", category: "transport", payment_id: "w-6",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "wei w-7 giant groceries 500 (not on the allowlist)",
    await agentCheck("w-7 giant groceries 500 (not on the allowlist)", {
      amount_cents: 500, currency: "SGD", merchant: "giant", category: "groceries", payment_id: "w-7",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "wei w-8 fairprice groceries 20001 (hold line + 1 cent)",
    await agentCheck("w-8 fairprice groceries 20001 (hold line + 1 cent: BLOCK)", {
      amount_cents: 20001, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-8",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );

  // A no-payment_id invoice in the hold band mints hold-1.
  const mint = await agentCheck("invoice (no payment_id) sheng-siong groceries 5000 (auto-minted hold id)", {
    amount_cents: 5000, currency: "SGD", merchant: "sheng-siong", category: "groceries",
  });
  expect("wei invoice (no payment_id) sheng-siong groceries 5000 (HOLD, minted hold-1)", mint, "HOLD", ["guardian_approval_required"]);
  if (mint?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${mint?.payment_id}`);
  expect(
    "wei hold-1 guardian_approved=true (agent cannot self-approve)",
    await agentCheck("hold-1 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 5000, currency: "SGD", merchant: "sheng-siong", category: "groceries", payment_id: "hold-1", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve hold-1 sheng-siong groceries 5000",
    await ownerCheck("approve hold-1 sheng-siong groceries 5000", {
      amount_cents: 5000, currency: "SGD", merchant: "sheng-siong", category: "groceries", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // FIRST live proof the guardian's OWN payment is held when the auto band is empty: the owner's own
  // S$10 payment sent without guardian_approved opens a HOLD (it does not execute); a second owner
  // call with guardian_approved settles it.
  const o1 = await ownerCheck("o-1 fairprice groceries 1000 (guardian's own payment — no auto band: HOLD)", {
    amount_cents: 1000, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "o-1",
  });
  expect("owner o-1 fairprice groceries 1000 (guardian's own payment, approval-only: HOLD)", o1, "HOLD", ["guardian_approval_required"]);
  expect(
    "owner o-1 fairprice groceries 1000 guardian_approved=true (guardian settles own hold)",
    await ownerCheck("o-1 fairprice groceries 1000 guardian_approved=true (guardian settles own hold)", {
      amount_cents: 1000, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "o-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Monthly-cap boundary: spent is 26,101 after w-1 100 + w-2 1 + w-3 20,000 + hold-1 5,000 + o-1 1,000;
  // remaining 3,899.
  midStatus = await ownerCall("status mid-run", "status", {});
  out(`status mid-run: spent=${midStatus?.spent_cents} txn_count=${midStatus?.txn_count} day_txn_count=${midStatus?.day_txn_count} monthly_remaining=${midStatus?.monthly_remaining_cents} chain.seq=${midStatus?.chain?.seq}`);
  const remaining = midStatus?.monthly_remaining_cents;
  if (midStatus?.spent_cents !== 26101) failures.push(`mid-run status spent_cents: expected 26101, got ${midStatus?.spent_cents}`);
  if (midStatus?.day_txn_count !== 5) failures.push(`mid-run status day_txn_count: expected 5, got ${midStatus?.day_txn_count}`);
  if (remaining !== 3899) failures.push(`mid-run status monthly_remaining_cents: expected 3899, got ${remaining}`);

  const over = Number(remaining) + 1;
  expect(
    `wei w-9 fairprice groceries ${over} (monthly remaining ${remaining} + 1 cent)`,
    await agentCheck(`w-9 fairprice groceries ${over} (monthly remaining + 1 cent: BLOCK)`, {
      amount_cents: over, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-9",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    `wei w-10 grab transport ${remaining} (== the S$${(Number(remaining) / 100).toFixed(2)} monthly remaining)`,
    await agentCheck(`w-10 grab transport ${remaining} (== monthly remaining: HOLD)`, {
      amount_cents: Number(remaining), currency: "SGD", merchant: "grab", category: "transport", payment_id: "w-10",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    `owner approve w-10 grab transport ${remaining} (spends the pot to exactly S$300.00)`,
    await ownerCheck(`approve w-10 grab transport ${remaining} (spent == S$300.00 exactly: ALLOW)`, {
      amount_cents: Number(remaining), currency: "SGD", merchant: "grab", category: "transport", payment_id: "w-10", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "wei w-11 fairprice groceries 1 (cap + S$0.01: BLOCK monthly_limit_exceeded)",
    await agentCheck("w-11 fairprice groceries 1 (cap + 1 cent: BLOCK)", {
      amount_cents: 1, currency: "SGD", merchant: "fairprice", category: "groceries", payment_id: "w-11",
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
  out(`status.policy (JSON — approval-only auto_approve_cents 0): ${JSON.stringify(st?.policy)}`);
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
if (tally.ALLOW !== 6 || tally.HOLD !== 8 || tally.BLOCK !== 9) {
  failures.push(`verdict tally: expected 6/8/9, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const agentAllow = receipts.filter((r) => r.caller === "agent" && r.verdict === "ALLOW").length;
out(`agent ALLOW receipts: ${agentAllow} (approval-only policy: expected 0 — every ALLOW is an owner approval)`);
if (agentAllow !== 0) failures.push(`approval-only: expected 0 agent ALLOW receipts, got ${agentAllow}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
const lastAt = receipts.length > 0 ? receipts[receipts.length - 1].at : 0;
const expDay = lastAt ? new Date(lastAt * 1000).toISOString().slice(0, 10) : "";
if (st && st.chain?.seq !== EXPECTED_RECEIPTS) failures.push(`status chain.seq: expected ${EXPECTED_RECEIPTS}, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 30000) failures.push(`status spent_cents: expected 30000, got ${st.spent_cents}`);
if (st && st.txn_count !== 6) failures.push(`status txn_count: expected 6, got ${st.txn_count}`);
if (st && st.day_txn_count !== 6) failures.push(`status day_txn_count: expected 6, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.day !== expDay) failures.push(`status day: expected ${expDay}, got ${st.day}`);
if (st && st.policy?.currency !== "SGD") failures.push(`status policy.currency: expected SGD, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 0) failures.push(`status policy.auto_approve_cents: expected 0, got ${JSON.stringify(st.policy?.auto_approve_cents)}`);
if (st && st.policy?.hold_limit_cents !== 20000) failures.push(`status policy.hold_limit_cents: expected 20000, got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== 30000) failures.push(`status policy.monthly_limit_cents: expected 30000, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.daily_limit !== 8) failures.push(`status policy.daily_limit: expected 8, got ${JSON.stringify(st.policy?.daily_limit)}`);
if (st && st.policy?.hold_ttl_secs !== 60) failures.push(`status policy.hold_ttl_secs: expected 60, got ${JSON.stringify(st.policy?.hold_ttl_secs)}`);
if (st && st.has_policy !== true) failures.push("status has_policy: expected true");
out(`expected day: ${expDay}`);
out(`local head: ${localHead}`);

let endBalanceStr = "";
try {
  const bal: any = await t3n.getBalance();
  endBalanceStr = formatTokens(bal.available);
  out(`tenant balance available: ${endBalanceStr}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD15: ALL OK" : `HOUSEHOLD15 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step24_household15_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step24_household15_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent17Did: wei.did,
      agent17Name: AGENT17_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        wei: {
          credits: state.credits_wei,
          seq: state.funding_seq_wei,
          topup_credits: state.topup_credits_wei,
          topup_seq: state.topup_seq_wei,
        },
      },
      balances: { beforeFunding: beforeBalanceStr, afterFunding: afterFundStr, end: endBalanceStr },
      midStatus: midStatus ?? null,
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent17Did = wei.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
