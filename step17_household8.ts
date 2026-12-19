/**
 * Step 17 — household 8: THE RENOVATION POT — one org-owned agent ("Kavach Guard — Builder")
 * drawing on the homeowner's £1,000 renovation pot with a 60 s hold TTL.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step17_household8.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 3,000 credits from the tenant
 * balance, frees a delegatee slot on the tenant's member-delegation document (full at 10 after
 * step 16) by retiring the tenant's onboarding-era voicepay self-grant row, grants the builder
 * `pausevault::check-payment` v0.1.1 only, installs the renovation policy
 * (`contract/examples/policy_renovation.json`: auto ≤ £50, hold to £500, £1,000 monthly pot,
 * 4 payments/day, six-merchant allowlist, crypto-exchange / gift-cards blocked, 60 s hold TTL)
 * and runs seventeen live checks against the vault:
 *   builder r-1 wickes building-materials 4500      ALLOW auto_approve
 *   builder r-2 screwfix tools 18500 (no id given)   HOLD  guardian_approval_required (hold, 60 s TTL)
 *   builder r-2 guardian_approved=true               HOLD  approval_requires_owner (agent cannot self-approve)
 *   builder r-2 amount 19000                         BLOCK hold_mismatch
 *   builder r-3 crypto-exchange building-materials   BLOCK merchant_blocked
 *   builder r-4 argos tools 8000                     BLOCK merchant_not_allowed
 *   builder r-5 wickes holiday 6000                  BLOCK category_not_allowed
 *   builder r-6 screwfix tools 65000                 BLOCK amount_above_hold_limit
 *   owner   approve r-2 after the 60 s TTL           HOLD  guardian_approval_required, hold_expired
 *                                                          (even the owner cannot approve an expired hold:
 *                                                           it is renewed with a fresh 60 s TTL first)
 *   owner   approve r-2 screwfix tools 18500         ALLOW guardian_approved
 *   builder r-2 replay after approval                BLOCK duplicate_payment
 *   builder (no payment_id) city-plumbing trades 46800 HOLD → MINTED hold-1
 *   owner   approve hold-1 city-plumbing trades 46800 ALLOW guardian_approved
 *   builder r-8 selco delivery 22000                 HOLD  guardian_approval_required
 *   owner   approve r-8 selco delivery 22000         ALLOW guardian_approved (day cap now full, 4)
 *   builder r-9 wickes building-materials 5000       BLOCK daily_limit_reached
 *   builder r-10 toolstation tools 9500              BLOCK monthly_limit_exceeded (£1,000 pot)
 *
 * Writes: proof/step17_household8_run.log, proof/step17_household8_state.json
 * Idempotent: existing T3N_AGENT10_DID is reused; funding is recorded in .step17_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step17_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT10_NAME = "Kavach Guard — Builder";
const AGENT_CREDITS = 3000;
// First attempt ran out of agent credit at the 12th delegated call of 13 (HTTP 403 ≈ insufficient
// credit after 11 calls on 3,000); top up 4,000 so the full 17-receipt scenario fits in one run.
const AGENT_TOPUP = 4000;
const POLICY_FILE = `${REPO}/contract/examples/policy_renovation.json`;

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
out("== Step 17 — household 8: the renovation pot, one agent (Kavach Guard — Builder) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned builder agent of household 8.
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

const builder = await ensureAgent("T3N_AGENT10_DID", "T3N_AGENT10_API_KEY", "T3N_AGENT10_KEY_ID", AGENT10_NAME);
if (!builder.apiKey) throw new Error("missing builder API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_builder) {
  const seq: any = await t3n.fundAgent(builder.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 8 (Builder) renovation-pot agent credit",
  });
  state.funded_builder = true;
  state.funding_seq_builder = seq?.seqNo ?? seq;
  state.credits_builder = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to builder ${builder.did} (seq ${state.funding_seq_builder})`);
} else {
  out(`already funded ${state.credits_builder} credits to builder (seq ${state.funding_seq_builder})`);
}
if (!state.topup_builder) {
  const seq: any = await t3n.fundAgent(builder.did, toBaseUnits(AGENT_TOPUP), {
    note: "Kavach household 8 (Builder) top-up — 13 delegated checks in one run",
  });
  state.topup_builder = true;
  state.topup_seq_builder = seq?.seqNo ?? seq;
  state.credits_builder = AGENT_CREDITS + AGENT_TOPUP;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`topped up ${AGENT_TOPUP} credits to builder ${builder.did} (seq ${state.topup_seq_builder})`);
} else {
  out(`already topped up ${AGENT_TOPUP} credits to builder (seq ${state.topup_seq_builder})`);
}
out(`builder credits funded in total: ${state.credits_builder}`);
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the builder may call pausevault::check-payment v0.1.1 only.
//
// Platform finding carried over from step 16: the member-delegation document allows at most 10
// unique delegatees, and it is full (tenant + agents 1–9). To onboard household 8 without a
// second owner identity, free ONE slot by retiring the tenant's own onboarding-era
// `voicepay::authorize-payment` self-grant row (fanOutGrant from step 5; already proven live in
// ONBOARDING.md, no vault flow calls voicepay — agent 1 keeps its own voicepay row so the
// original voicepay demo stays reproducible). Then grant the builder check-payment.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(builder.did)) {
    out(`grant already present: Builder → check-payment v${version}`);
    return;
  }
  const before = grants.length;
  grants = grants.filter((g: any) => !(g.grantee === tenantDid && g.function === "authorize-payment"));
  if (grants.length === before) throw new Error("expected to retire the tenant voicepay self-grant row to free a delegatee slot");
  out(`retired ${before - grants.length} tenant voicepay self-grant row(s) to free a delegatee slot (cap: 10)`);
  grants.push({ grantee: builder.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Builder → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the renovation policy).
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
out("== reset vault (owner forget + set-policy policy_renovation.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Seventeen evaluated checks as the builder / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(apiKey: string, label: string, input: unknown): Promise<any> {
  const res = await withRetry(`builder check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey,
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
  out(`builder ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 8 (Builder, renovation pot, 60 s hold TTL) ==");
try {
  expect(
    "builder r-1 wickes building-materials 4500",
    await agentCheck(builder.apiKey, "r-1 wickes building-materials 4500", {
      amount_cents: 4500, currency: "GBP", merchant: "wickes", category: "building-materials", payment_id: "r-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  holdCreatedAt = Date.now();
  expect(
    "builder r-2 screwfix tools 18500 (hold, 60 s TTL)",
    await agentCheck(builder.apiKey, "r-2 screwfix tools 18500 (hold, 60 s TTL)", {
      amount_cents: 18500, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "builder r-2 guardian_approved=true (delegated self-approve)",
    await agentCheck(builder.apiKey, "r-2 guardian_approved=true (agent)", {
      amount_cents: 18500, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "builder r-2 amount 19000 (hold mismatch)",
    await agentCheck(builder.apiKey, "r-2 amount 19000 (hold mismatch)", {
      amount_cents: 19000, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "builder r-3 crypto-exchange building-materials 10000 (blocked merchant)",
    await agentCheck(builder.apiKey, "r-3 crypto-exchange building-materials 10000 (blocked merchant)", {
      amount_cents: 10000, currency: "GBP", merchant: "crypto-exchange", category: "building-materials", payment_id: "r-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "builder r-4 argos tools 8000 (not in allowlist)",
    await agentCheck(builder.apiKey, "r-4 argos tools 8000 (not in allowlist)", {
      amount_cents: 8000, currency: "GBP", merchant: "argos", category: "tools", payment_id: "r-4",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "builder r-5 wickes holiday 6000 (category not allowed)",
    await agentCheck(builder.apiKey, "r-5 wickes holiday 6000 (category not allowed)", {
      amount_cents: 6000, currency: "GBP", merchant: "wickes", category: "holiday", payment_id: "r-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "builder r-6 screwfix tools 65000 (above hold limit)",
    await agentCheck(builder.apiKey, "r-6 screwfix tools 65000 (above hold limit)", {
      amount_cents: 65000, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-6",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );

  // Wait for the 60 s hold TTL on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the r-2 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  // NEW: even the owner cannot approve an expired hold — the contract renews it with a fresh TTL.
  expect(
    "owner approve r-2 after TTL (expired hold cannot be approved)",
    await ownerApprove("owner approve r-2 after TTL (expired hold)", {
      amount_cents: 18500, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve r-2 screwfix tools 18500",
    await ownerApprove("owner approve r-2 screwfix tools 18500", {
      amount_cents: 18500, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "builder r-2 replay after approval (duplicate)",
    await agentCheck(builder.apiKey, "r-2 replay after approval (duplicate)", {
      amount_cents: 18500, currency: "GBP", merchant: "screwfix", category: "tools", payment_id: "r-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck(builder.apiKey, "city-plumbing trades 46800 (no payment_id -> minted hold)", {
    amount_cents: 46800, currency: "GBP", merchant: "city-plumbing", category: "trades",
  });
  expect("builder minted hold city-plumbing trades 46800", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);

  expect(
    "owner approve hold-1 city-plumbing trades 46800",
    await ownerApprove("owner approve hold-1 city-plumbing trades 46800", {
      amount_cents: 46800, currency: "GBP", merchant: "city-plumbing", category: "trades", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "builder r-8 selco delivery 22000 (hold)",
    await agentCheck(builder.apiKey, "r-8 selco delivery 22000 (hold)", {
      amount_cents: 22000, currency: "GBP", merchant: "selco", category: "delivery", payment_id: "r-8",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve r-8 selco delivery 22000",
    await ownerApprove("owner approve r-8 selco delivery 22000", {
      amount_cents: 22000, currency: "GBP", merchant: "selco", category: "delivery", payment_id: "r-8", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "builder r-9 wickes building-materials 5000 (daily limit reached)",
    await agentCheck(builder.apiKey, "r-9 wickes building-materials 5000 (daily limit reached)", {
      amount_cents: 5000, currency: "GBP", merchant: "wickes", category: "building-materials", payment_id: "r-9",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "builder r-10 toolstation tools 9500 (monthly limit exceeded)",
    await agentCheck(builder.apiKey, "r-10 toolstation tools 9500 (monthly limit exceeded)", {
      amount_cents: 9500, currency: "GBP", merchant: "toolstation", category: "tools", payment_id: "r-10",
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
} catch (e: any) {
  out(`status err: ${String(e?.message ?? e).slice(0, 200)}`);
  failures.push("status failed");
}

const chain = verifyChain(receipts);
out(`receipt chain (${receipts.length} receipts): ${chain.ok ? "VERIFIED" : "FAILED"} — ${chain.detail}`);
if (!chain.ok) failures.push(`chain: ${chain.detail}`);
if (receipts.length !== 17) failures.push(`expected 17 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 17) failures.push(`status chain.seq: expected 17, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 91800) failures.push(`status spent_cents: expected 91800, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 4) failures.push(`status day_txn_count: expected 4, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 8200) failures.push(`status monthly_remaining_cents: expected 8200, got ${st.monthly_remaining_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD8: ALL OK" : `HOUSEHOLD8 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step17_household8_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step17_household8_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent10Did: builder.did,
      agent10Name: AGENT10_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        builder: {
          credits: state.credits_builder,
          seq: state.funding_seq_builder,
          topup_credits: AGENT_TOPUP,
          topup_seq: state.topup_seq_builder,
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
state.agent10Did = builder.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
