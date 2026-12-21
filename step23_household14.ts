/**
 * Step 23 — household 14: YUKI'S TOKYO ALLOWANCE — the FIRST JPY policy (seventh currency; JPY has no
 * minor unit, so the contract's integer amount field holds whole yen), the FIRST live policy with NO
 * `daily_limit` key (proving the optional daily cap is really absent: eight same-day charges ALLOW,
 * where every earlier policy capped at 3–10/day), the FIRST live rejection of invalid policies at
 * `set-policy` (six malformed policies refused with HTTP 400, then an agent check still returns BLOCK
 * `no_policy` — nothing was stored), and the FIRST live proof of the 60 s MINIMUM `hold_ttl_secs`
 * boundary (hold expiry + renewal at exactly 60 s), plus the exact monthly-cap boundary pair.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step23_household14.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 7,000 credits from the tenant balance,
 * frees a delegatee slot on the tenant's member-delegation document (full at 10 unique delegatees
 * after step 22) by retiring ALL grant rows of household 7's co-agent (T3N_AGENT9_DID, Kavach Guard
 * — Carer; its 7 receipts stay pinned, Nani keeps the care-pot receipts), grants the new agent
 * `pausevault::check-payment` v0.1.1 only, resets the vault (`forget`), tries six INVALID policies
 * and proves nothing was stored (`no_policy`), installs the JPY policy
 * (`contract/examples/policy_tokyo_jpy.json`: currency JPY, auto ≤ ¥1,000, hold ≤ ¥10,000, ¥30,000
 * monthly pot, categories groceries/transport/books/electronics/food, allowed merchants
 * seven-eleven/lawson/family-mart/jr-east/kinokuniya, blocked casino/crypto-exchange/gift-cards/
 * pachinko, hold_ttl_secs 60 (the MINIMUM), **NO `daily_limit` key**), then runs twenty-seven live
 * checks against the vault:
 *   yuki y-1 seven-eleven groceries 1000 (== auto line)           ALLOW auto_approve
 *   yuki y-2 lawson groceries 1001 (auto + 1)                     HOLD  guardian_approval_required
 *        ^ hold.expires_at − receipt.at == 60 s (MIN hold TTL boundary — first live proof)
 *   yuki y-2 guardian_approved=true (agent)                       HOLD  approval_requires_owner
 *   [wait 63 s — the 60 s hold expires]
 *   owner approve y-2 lawson groceries 1001                       HOLD  guardian_approval_required, hold_expired
 *        ^ renewed expires_at − receipt.at == 60 s (60 s renewal, still the minimum TTL)
 *   owner approve y-2 lawson groceries 1001                       ALLOW guardian_approved
 *   yuki y-2 replay                                               BLOCK duplicate_payment
 *   yuki y-3 casino groceries 500                                 BLOCK merchant_blocked
 *   yuki y-4 seven-eleven crypto 500                              BLOCK category_not_allowed
 *   yuki y-5 lawson groceries 500 GBP                             BLOCK currency_mismatch
 *   yuki y-6 famima groceries 500 (not on allowlist)              BLOCK merchant_not_allowed
 *   yuki y-7 seven-eleven electronics 10001 (hold line + 1)       BLOCK amount_above_hold_limit
 *   yuki y-8 kinokuniya books 10000 (== hold line)                HOLD  guardian_approval_required
 *   owner approve y-8 amount 9999                                 BLOCK hold_mismatch
 *   owner approve y-8 kinokuniya books 10000                      ALLOW guardian_approved
 *   yuki y-9 jr-east transport 800                                ALLOW auto_approve (4th charge today)
 *   yuki y-10 seven-eleven food 900                               ALLOW auto_approve (5th)
 *   yuki y-11 lawson food 700                                     ALLOW auto_approve (6th — NO daily limit)
 *   yuki y-12 jr-east transport 600                               ALLOW auto_approve (7th — NO daily limit)
 *   owner o-1 family-mart groceries 500 (guardian's own payment)  ALLOW auto_approve (8th)
 *   yuki (no payment_id) lawson books 9000                        HOLD  guardian_approval_required → mints hold-1
 *   yuki hold-1 guardian_approved=true (agent)                    HOLD  approval_requires_owner
 *   owner approve hold-1 lawson books 9000                        ALLOW guardian_approved
 *   yuki y-14 jr-east transport 5500 (remaining 5,499 → +1)       BLOCK monthly_limit_exceeded
 *   yuki y-15 lawson groceries 5499 (== remaining 5,499)          HOLD  guardian_approval_required
 *   owner approve y-15 lawson groceries 5499                      ALLOW guardian_approved (spent == ¥30,000)
 *   yuki y-16 seven-eleven groceries 1 (cap + 1 yen)              BLOCK monthly_limit_exceeded
 *   owner o-2 seven-eleven electronics 10001 (owner ceiling)      BLOCK amount_above_hold_limit
 *
 * Writes: proof/step23_household14_run.log, proof/step23_household14_state.json
 * Idempotent: existing T3N_AGENT16_DID is reused; funding is recorded in .step23_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step23_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT16_NAME = "Kavach Guard — Yuki";
const AGENT_CREDITS = 7000;
const POLICY_FILE = `${REPO}/contract/examples/policy_tokyo_jpy.json`;
const MIN_TTL_SECS = 60;
const EXPECTED_RECEIPTS = 27;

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
out("== Step 23 — household 14: Yuki's Tokyo allowance, one agent (Kavach Guard — Yuki), first JPY policy, first live policy with NO daily_limit (8 same-day charges ALLOW), first live invalid-policy rejection at set-policy, first 60 s MIN hold TTL boundary + exact monthly-cap boundary ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 14.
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

const yuki = await ensureAgent("T3N_AGENT16_DID", "T3N_AGENT16_API_KEY", "T3N_AGENT16_KEY_ID", AGENT16_NAME);
if (!yuki.apiKey) throw new Error("missing yuki API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
const beforeBalanceStr = formatTokens(beforeBalance.available);
out(`tenant balance before: ${beforeBalanceStr}`);
if (!state.funded_yuki) {
  const seq: any = await t3n.fundAgent(yuki.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 14 (Yuki, JPY Tokyo allowance) agent credit — 19 delegated checks + probes",
  });
  state.funded_yuki = true;
  state.funding_seq_yuki = seq?.seqNo ?? seq;
  state.credits_yuki = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to yuki ${yuki.did} (seq ${state.funding_seq_yuki})`);
} else {
  out(`already funded ${state.credits_yuki} credits to yuki (seq ${state.funding_seq_yuki})`);
}
const afterFund: any = await t3n.getBalance();
const afterFundStr = formatTokens(afterFund.available);
out(`tenant balance after funding: ${afterFundStr}`);

// 3. Delegation: the Yuki agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents 1, 7–15).
// Free ONE slot by retiring ALL grant rows of household 7's co-agent (T3N_AGENT9_DID, Kavach Guard
// — Carer): its 7 receipts stay pinned, co-agent Nani keeps household 7's shared care-pot receipts,
// and every code Carer proved is re-proved by later households.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(yuki.did)) {
    out(`grant already present: Yuki → check-payment v${version}`);
    return;
  }
  const retireDid = rt.T3N_AGENT9_DID;
  if (!retireDid) throw new Error("missing T3N_AGENT9_DID in runtime env (expected household 7's co-agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== retireDid);
  if (grants.length === before) {
    throw new Error("expected to retire household 7's co-agent grant rows, removed 0");
  }
  if (grants.some((g: any) => g.grantee === retireDid)) {
    throw new Error("household 7's co-agent still appears in the delegation doc");
  }
  out(`retired all ${before - grants.length} grant row(s) of household 7's co-agent (Carer, …${retireDid.slice(-8)}) to free a delegatee slot (cap: 10 unique delegatees)`);
  grants.push({ grantee: yuki.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Yuki → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget), try INVALID policies, prove nothing was stored, then install
// the JPY policy.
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
if (policy.daily_limit !== undefined) throw new Error("Tokyo policy must OMIT daily_limit (no-daily-cap proof)");
if (policy.hold_ttl_secs !== MIN_TTL_SECS) throw new Error(`Tokyo policy must set hold_ttl_secs to the 60 s minimum`);
if (policy.currency !== "JPY") throw new Error("Tokyo policy must be JPY");
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);

out("");
out("== invalid policies at set-policy (expect six HTTP 400 refusals; nothing stored) ==");
const invalidPolicies: { name: string; policy: any; status: string; message: string }[] = [
  {
    name: "auto_approve_cents above hold_limit_cents",
    policy: { ...policy, auto_approve_cents: 20000 },
  },
  {
    name: "hold_ttl_secs 30 below the 60 s minimum",
    policy: { ...policy, hold_ttl_secs: 30 },
  },
  {
    name: "unknown key daily_limits (deny_unknown_fields)",
    policy: { ...policy, daily_limits: 5 },
  },
  {
    name: "daily_limit 0 (below the 1..1000 range)",
    policy: { ...policy, daily_limit: 0 },
  },
  {
    name: "duplicate category",
    policy: { ...policy, allowed_categories: ["groceries", "groceries"] },
  },
  {
    name: "uppercase merchant slug",
    policy: { ...policy, allowed_merchants: ["Seven-Eleven", "lawson", "family-mart", "jr-east", "kinokuniya"] },
  },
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

const receipts: Receipt[] = [];
const failures: string[] = [...invalidFailures];
let minTtlDelta: number | null = null;
let renewalTtlDelta: number | null = null;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`yuki check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: yuki.apiKey,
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
  out(`yuki ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
  if (res?.receipt) {
    out(`   receipt seq=${res.receipt.seq} prev=${String(res.receipt.prev_head).slice(0, 12)}… head=${String(res.receipt.head).slice(0, 12)}…`);
  } else {
    out(`   no receipt (${JSON.stringify(res?.reasons)} path) — the refused set-policy calls stored nothing`);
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
out("== no-policy probe after the six refused set-policy calls (expect BLOCK no_policy, no receipt) ==");
try {
  const nop = await agentCheck("pre-1 lawson groceries 500 (vault must still be empty)", {
    amount_cents: 500, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "pre-1",
  });
  expect("yuki pre-1 after refused policies: BLOCK no_policy", nop, "BLOCK", ["no_policy"]);
  if (nop?.receipt) failures.push("no-policy probe returned a receipt (chain should be empty)");
  out(`no-policy probe: verdict=${nop?.verdict} reasons=${JSON.stringify(nop?.reasons)} receipt=${nop?.receipt === null ? "null" : "PRESENT"}`);
} catch (e: any) {
  failures.push(`no-policy probe failed: ${String(e?.message ?? e).slice(0, 160)}`);
}

out("");
out("== install the JPY policy (no daily_limit key; hold_ttl_secs 60 = minimum) ==");
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);
if (setp?.policy_set !== true) failures.push(`set-policy: expected policy_set true, got ${JSON.stringify(setp)}`);

out("");
out("== invalid payment inputs (expect HTTP 400 refusals; no receipts, no ledger movement) ==");
const invalidPayments: { name: string; input: any; status: string; message: string }[] = [
  { name: "amount_cents 0", input: { amount_cents: 0, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "bad-1" }, status: "", message: "" },
  { name: "uppercase merchant slug", input: { amount_cents: 500, currency: "JPY", merchant: "Seven-Eleven", category: "groceries", payment_id: "bad-2" }, status: "", message: "" },
];
for (const bad of invalidPayments) {
  try {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: yuki.apiKey,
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

out("");
out("== checks as household 14 (Yuki, ¥30,000 Tokyo allowance, JPY, allowlist, NO daily_limit, hold_ttl_secs 60 = minimum) ==");
try {
  expect(
    "yuki y-1 seven-eleven groceries 1000 (== the ¥1,000 auto line)",
    await agentCheck("y-1 seven-eleven groceries 1000 (== auto line: ALLOW)", {
      amount_cents: 1000, currency: "JPY", merchant: "seven-eleven", category: "groceries", payment_id: "y-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // FIRST live proof of the 60 s MINIMUM hold TTL boundary: hold_ttl_secs = 60 is the smallest value
  // validate_policy accepts; the returned hold must expire exactly 60 s after the receipt timestamp.
  const y2 = await agentCheck("y-2 lawson groceries 1001 (auto + 1 yen; 60 s MIN hold TTL)", {
    amount_cents: 1001, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-2",
  });
  expect("yuki y-2 lawson groceries 1001 (auto + 1: HOLD, 60 s MIN TTL)", y2, "HOLD", ["guardian_approval_required"]);
  if (y2?.hold?.expires_at && y2?.receipt?.at) {
    minTtlDelta = y2.hold.expires_at - y2.receipt.at;
    out(`   min hold TTL check: hold.expires_at ${y2.hold.expires_at} − receipt.at ${y2.receipt.at} = ${minTtlDelta} s (expected ${MIN_TTL_SECS})`);
    if (minTtlDelta !== MIN_TTL_SECS) {
      failures.push(`min hold TTL: expected ${MIN_TTL_SECS} s, got ${minTtlDelta} s`);
    }
  } else {
    failures.push("min hold TTL: HOLD response carried no hold.expires_at / receipt.at");
  }
  expect(
    "yuki y-2 guardian_approved=true (agent cannot self-approve)",
    await agentCheck("y-2 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 1001, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );

  out("");
  out("== waiting 63 s for the 60 s hold TTL to expire (hold_expired renewal at the minimum TTL) ==");
  await sleep(63_000);
  const y2exp = await ownerCheck("owner approve y-2 lawson groceries 1001 (after the 60 s TTL: HOLD hold_expired, renewed)", {
    amount_cents: 1001, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-2", guardian_approved: true,
  });
  expect("owner approve y-2 after 60 s TTL (hold_expired)", y2exp, "HOLD", ["guardian_approval_required", "hold_expired"]);
  if (y2exp?.hold?.expires_at && y2exp?.receipt?.at) {
    renewalTtlDelta = y2exp.hold.expires_at - y2exp.receipt.at;
    out(`   renewed hold TTL check: hold.expires_at ${y2exp.hold.expires_at} − receipt.at ${y2exp.receipt.at} = ${renewalTtlDelta} s (expected ${MIN_TTL_SECS})`);
    if (renewalTtlDelta !== MIN_TTL_SECS) {
      failures.push(`renewed hold TTL: expected ${MIN_TTL_SECS} s, got ${renewalTtlDelta} s`);
    }
  } else {
    failures.push("renewed hold TTL: expired-hold response carried no hold.expires_at / receipt.at");
  }
  expect(
    "owner approve y-2 lawson groceries 1001 (inside the fresh 60 s window)",
    await ownerCheck("owner approve y-2 lawson groceries 1001 (fresh 60 s window: ALLOW)", {
      amount_cents: 1001, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "yuki y-2 replay after approval (duplicate)",
    await agentCheck("y-2 replay after approval (duplicate)", {
      amount_cents: 1001, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  expect(
    "yuki y-3 casino groceries 500 (blocked merchant)",
    await agentCheck("y-3 casino groceries 500 (blocked merchant)", {
      amount_cents: 500, currency: "JPY", merchant: "casino", category: "groceries", payment_id: "y-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "yuki y-4 seven-eleven crypto 500 (category not allowed)",
    await agentCheck("y-4 seven-eleven crypto 500 (category not allowed)", {
      amount_cents: 500, currency: "JPY", merchant: "seven-eleven", category: "crypto", payment_id: "y-4",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "yuki y-5 lawson groceries 500 GBP (currency mismatch on a JPY pot)",
    await agentCheck("y-5 lawson groceries 500 GBP (currency mismatch)", {
      amount_cents: 500, currency: "GBP", merchant: "lawson", category: "groceries", payment_id: "y-5",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "yuki y-6 famima groceries 500 (not on allowlist)",
    await agentCheck("y-6 famima groceries 500 (not on the allowlist)", {
      amount_cents: 500, currency: "JPY", merchant: "famima", category: "groceries", payment_id: "y-6",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "yuki y-7 seven-eleven electronics 10001 (hold line + 1 yen)",
    await agentCheck("y-7 seven-eleven electronics 10001 (hold line + 1 yen: BLOCK)", {
      amount_cents: 10001, currency: "JPY", merchant: "seven-eleven", category: "electronics", payment_id: "y-7",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "yuki y-8 kinokuniya books 10000 (== the ¥10,000 hold line)",
    await agentCheck("y-8 kinokuniya books 10000 (== hold line: HOLD)", {
      amount_cents: 10000, currency: "JPY", merchant: "kinokuniya", category: "books", payment_id: "y-8",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve y-8 amount 9999 (hold mismatch)",
    await ownerCheck("approve y-8 amount 9999 (hold mismatch)", {
      amount_cents: 9999, currency: "JPY", merchant: "kinokuniya", category: "books", payment_id: "y-8", guardian_approved: true,
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "owner approve y-8 kinokuniya books 10000",
    await ownerCheck("approve y-8 kinokuniya books 10000", {
      amount_cents: 10000, currency: "JPY", merchant: "kinokuniya", category: "books", payment_id: "y-8", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // No daily_limit: every earlier policy capped the day at 3–10 charges. This policy omits the key,
  // so the 5th, 6th, 7th and 8th same-day charges must ALL still ALLOW.
  expect(
    "yuki y-9 jr-east transport 800 (4th charge today)",
    await agentCheck("y-9 jr-east transport 800 (4th charge today)", {
      amount_cents: 800, currency: "JPY", merchant: "jr-east", category: "transport", payment_id: "y-9",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "yuki y-10 seven-eleven food 900 (5th charge today)",
    await agentCheck("y-10 seven-eleven food 900 (5th charge today)", {
      amount_cents: 900, currency: "JPY", merchant: "seven-eleven", category: "food", payment_id: "y-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "yuki y-11 lawson food 700 (6th charge today — NO daily_limit key: no cap)",
    await agentCheck("y-11 lawson food 700 (6th charge today — NO daily limit)", {
      amount_cents: 700, currency: "JPY", merchant: "lawson", category: "food", payment_id: "y-11",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "yuki y-12 jr-east transport 600 (7th charge today — NO daily_limit key: no cap)",
    await agentCheck("y-12 jr-east transport 600 (7th charge today — NO daily limit)", {
      amount_cents: 600, currency: "JPY", merchant: "jr-east", category: "transport", payment_id: "y-12",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "owner o-1 family-mart groceries 500 (guardian's own payment — 8th charge today)",
    await ownerCheck("o-1 family-mart groceries 500 (guardian's own payment: ALLOW)", {
      amount_cents: 500, currency: "JPY", merchant: "family-mart", category: "groceries", payment_id: "o-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // A no-payment_id invoice in the hold band mints hold-1.
  const mint = await agentCheck("invoice (no payment_id) lawson books 9000 (auto-minted hold id)", {
    amount_cents: 9000, currency: "JPY", merchant: "lawson", category: "books",
  });
  expect("yuki invoice (no payment_id) lawson books 9000 (HOLD, minted hold-1)", mint, "HOLD", ["guardian_approval_required"]);
  if (mint?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${mint?.payment_id}`);
  expect(
    "yuki hold-1 guardian_approved=true (agent cannot self-approve)",
    await agentCheck("hold-1 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 9000, currency: "JPY", merchant: "lawson", category: "books", payment_id: "hold-1", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve hold-1 lawson books 9000",
    await ownerCheck("approve hold-1 lawson books 9000", {
      amount_cents: 9000, currency: "JPY", merchant: "lawson", category: "books", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Monthly-cap boundary: spent is 15,501 after the 8th charge + 9,000 hold = 24,501; remaining 5,499.
  const mid = await ownerCall("status mid-run", "status", {});
  out(`status mid-run: spent=${mid?.spent_cents} txn_count=${mid?.txn_count} day_txn_count=${mid?.day_txn_count} monthly_remaining=${mid?.monthly_remaining_cents} chain.seq=${mid?.chain?.seq}`);
  if (mid?.spent_cents !== 24501) failures.push(`mid-run status spent_cents: expected 24501, got ${mid?.spent_cents}`);
  if (mid?.day_txn_count !== 9) failures.push(`mid-run status day_txn_count: expected 9, got ${mid?.day_txn_count}`);
  if (mid?.monthly_remaining_cents !== 5499) failures.push(`mid-run status monthly_remaining_cents: expected 5499, got ${mid?.monthly_remaining_cents}`);

  expect(
    "yuki y-14 jr-east transport 5500 (monthly remaining 5,499 + 1 yen)",
    await agentCheck("y-14 jr-east transport 5500 (monthly remaining + 1 yen: BLOCK)", {
      amount_cents: 5500, currency: "JPY", merchant: "jr-east", category: "transport", payment_id: "y-14",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    "yuki y-15 lawson groceries 5499 (== the ¥5,499 monthly remaining, hold band)",
    await agentCheck("y-15 lawson groceries 5499 (== monthly remaining: HOLD)", {
      amount_cents: 5499, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-15",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve y-15 lawson groceries 5499 (spends the pot to exactly ¥30,000)",
    await ownerCheck("approve y-15 lawson groceries 5499 (spent == ¥30,000 exactly: ALLOW)", {
      amount_cents: 5499, currency: "JPY", merchant: "lawson", category: "groceries", payment_id: "y-15", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "yuki y-16 seven-eleven groceries 1 (cap + 1 yen: BLOCK monthly_limit_exceeded)",
    await agentCheck("y-16 seven-eleven groceries 1 (cap + 1 yen: BLOCK)", {
      amount_cents: 1, currency: "JPY", merchant: "seven-eleven", category: "groceries", payment_id: "y-16",
    }),
    "BLOCK",
    ["monthly_limit_exceeded"],
  );
  expect(
    "owner o-2 seven-eleven electronics 10001 (guardian above the ¥10,000 ceiling)",
    await ownerCheck("o-2 seven-eleven electronics 10001 (guardian above the ceiling: BLOCK)", {
      amount_cents: 10001, currency: "JPY", merchant: "seven-eleven", category: "electronics", payment_id: "o-2",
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
  out(`status.policy (JSON — no daily_limit key): ${JSON.stringify(st?.policy)}`);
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
if (tally.ALLOW !== 10 || tally.HOLD !== 7 || tally.BLOCK !== 10) {
  failures.push(`verdict tally: expected 10/7/10, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== EXPECTED_RECEIPTS) failures.push(`status chain.seq: expected ${EXPECTED_RECEIPTS}, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 30000) failures.push(`status spent_cents: expected 30000, got ${st.spent_cents}`);
if (st && st.txn_count !== 10) failures.push(`status txn_count: expected 10, got ${st.txn_count}`);
if (st && st.day_txn_count !== 10) failures.push(`status day_txn_count: expected 10, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.policy?.currency !== "JPY") failures.push(`status policy.currency: expected JPY, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 1000) failures.push(`status policy.auto_approve_cents: expected 1000, got ${st.policy?.auto_approve_cents}`);
if (st && st.policy?.hold_limit_cents !== 10000) failures.push(`status policy.hold_limit_cents: expected 10000, got ${st.policy?.hold_limit_cents}`);
if (st && st.policy?.monthly_limit_cents !== 30000) failures.push(`status policy.monthly_limit_cents: expected 30000, got ${st.policy?.monthly_limit_cents}`);
if (st && st.policy?.hold_ttl_secs !== 60) failures.push(`status policy.hold_ttl_secs: expected 60, got ${JSON.stringify(st.policy?.hold_ttl_secs)}`);
if (st && st.policy && "daily_limit" in st.policy) failures.push(`status policy.daily_limit: expected ABSENT (no daily cap), got ${JSON.stringify(st.policy.daily_limit)}`);
if (st && st.has_policy !== true) failures.push("status has_policy: expected true");
if (st && st.day !== "2026-12-21") failures.push(`status day: expected 2026-12-21, got ${st.day}`);
out(`min hold TTL observed: ${minTtlDelta} s · renewed hold TTL observed: ${renewalTtlDelta} s (expected ${MIN_TTL_SECS} s each)`);
out(`local head: ${localHead}`);

let endBalanceStr = "";
try {
  const bal: any = await t3n.getBalance();
  endBalanceStr = formatTokens(bal.available);
  out(`tenant balance available: ${endBalanceStr}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD14: ALL OK" : `HOUSEHOLD14 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step23_household14_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step23_household14_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent16Did: yuki.did,
      agent16Name: AGENT16_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      invalidPolicies,
      invalidPayments,
      minTtlSecsObserved: minTtlDelta,
      renewalTtlSecsObserved: renewalTtlDelta,
      funding: {
        yuki: {
          credits: state.credits_yuki,
          seq: state.funding_seq_yuki,
        },
      },
      balances: { beforeFunding: beforeBalanceStr, afterFunding: afterFundStr, end: endBalanceStr },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent16Did = yuki.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
