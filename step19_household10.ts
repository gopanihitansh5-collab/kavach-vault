/**
 * Step 19 — household 10: LÉA'S TRAVEL POT — one org-owned agent ("Kavach Guard — Léa")
 * drawing on a €1,200/month travel pot in EUR, 60 s hold TTL, plus the FIRST live
 * mid-run `set-policy` tightening (auto ≤ €30 → ≤ €10, no reset; ledger + chain preserved).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step19_household10.ts
 *
 * The first EUR household (earlier policies were GBP and INR): the same contract 1315 checks
 * `currency` against the policy, so a GBP request against a EUR pot is a live `currency_mismatch`
 * block. Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,500 credits from the tenant
 * balance, frees a delegatee slot on the tenant's member-delegation document (full at 10 after
 * step 18) by retiring household 3's agent (Kavach Guard — Rohan; its 9 live receipts stay
 * pinned — every reason code it proved is re-proved by later households), grants the new agent
 * `pausevault::check-payment` v0.1.1 only, installs the EUR travel policy
 * (`contract/examples/policy_travel_eur.json`: auto ≤ €30, hold ≤ €300, €1,200 monthly pot,
 * 5 payments/day, six-merchant allowlist, casino / crypto-exchange / gift-cards / atm-cash
 * blocked, 60 s hold TTL) and runs twenty live checks against the vault:
 *   lea e-1 cafe food 1800 (€18)                    ALLOW auto_approve
 *   lea e-2 sncf transport 29500 (€295)             HOLD  guardian_approval_required (hold, 60 s TTL)
 *   lea e-2 guardian_approved=true                  HOLD  approval_requires_owner (agent cannot self-approve)
 *   lea e-2 amount 30000                            BLOCK hold_mismatch
 *   lea e-3 casino food 5000                        BLOCK merchant_blocked (casino)
 *   lea e-4 flixbus transport 4000                  BLOCK merchant_not_allowed
 *   lea e-5 booking souvenirs 15000                 BLOCK category_not_allowed
 *   lea e-6 airbnb lodging 35000 (€350)             BLOCK amount_above_hold_limit
 *   lea e-7 sncf transport 10000 GBP                BLOCK currency_mismatch (EUR pot, GBP request)
 *   owner   approve e-2 after the 60 s TTL          HOLD  guardian_approval_required, hold_expired
 *   owner   approve e-2 sncf transport 29500        ALLOW guardian_approved
 *   lea e-2 replay after approval                   BLOCK duplicate_payment
 *   lea (no payment_id) booking lodging 29500       HOLD → MINTED hold-1
 *   owner   approve hold-1 booking lodging 29500    ALLOW guardian_approved
 *   owner   set-policy TIGHT (auto ≤ €10, no forget)  {policy_set:true}  ← ledger + chain preserved
 *   lea e-8 cafe food 1800 (was ALLOW at €18)       HOLD  guardian_approval_required (tightening is immediate)
 *   owner   approve e-8 cafe food 1800              ALLOW guardian_approved
 *   lea e-9 carrefour groceries 29000 (€290)        HOLD  guardian_approval_required
 *   owner   approve e-9 carrefour groceries 29000   ALLOW guardian_approved (day cap now full, 5)
 *   lea e-10 cafe food 900 (€9, under the tight auto) BLOCK daily_limit_reached
 *   lea e-11 airbnb lodging 30000 (€300)            BLOCK monthly_limit_exceeded (€1,200 pot)
 *
 * Writes: proof/step19_household10_run.log, proof/step19_household10_state.json
 * Idempotent: existing T3N_AGENT12_DID is reused; funding is recorded in .step19_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step19_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT12_NAME = "Kavach Guard — Léa";
const AGENT_CREDITS = 5500;
const POLICY_FILE = `${REPO}/contract/examples/policy_travel_eur.json`;
const TIGHT_FILE = `${REPO}/contract/examples/policy_travel_eur_tight.json`;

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
out("== Step 19 — household 10: Léa's travel pot, one agent (Kavach Guard — Léa), EUR policy + first live set-policy tightening ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 10.
async function ensureAgent(
  didKey: string,
  apiKeyKey: string,
  keyIdKey: string,
  name: string,
): Promise<{ did: string; apiKey: any; keyId: string }> {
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

const lea = await ensureAgent("T3N_AGENT12_DID", "T3N_AGENT12_API_KEY", "T3N_AGENT12_KEY_ID", AGENT12_NAME);
if (!lea.apiKey) throw new Error("missing lea API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_lea) {
  const seq: any = await t3n.fundAgent(lea.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 10 (Léa, EUR travel pot) agent credit — 15 delegated checks",
  });
  state.funded_lea = true;
  state.funding_seq_lea = seq?.seqNo ?? seq;
  state.credits_lea = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to lea ${lea.did} (seq ${state.funding_seq_lea})`);
} else {
  out(`already funded ${state.credits_lea} credits to lea (seq ${state.funding_seq_lea})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the Léa agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents
// 1, 3–11). Free ONE slot by retiring household 3's agent (Kavach Guard — Rohan, T3N_AGENT3_DID):
// its 9 live receipts (step 12) stay pinned in the proof pack, and every reason code it proved
// is re-proved by later households. Then grant the new agent check-payment.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(lea.did)) {
    out(`grant already present: Léa → check-payment v${version}`);
    return;
  }
  const rohanDid = rt.T3N_AGENT3_DID;
  if (!rohanDid) throw new Error("missing T3N_AGENT3_DID in runtime env (expected household 3's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== rohanDid);
  if (grants.length === before) throw new Error("expected to retire household 3 (Rohan) to free a delegatee slot");
  out(`retired ${before - grants.length} household-3 (Rohan) grant row(s) to free a delegatee slot (cap: 10)`);
  grants.push({ grantee: lea.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Léa → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the EUR travel policy).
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
out("== reset vault (owner forget + set-policy policy_travel_eur.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
const tightPolicy = JSON.parse(fs.readFileSync(TIGHT_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Twenty evaluated checks as Léa / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(apiKey: any, label: string, input: unknown): Promise<any> {
  const res = await withRetry(`lea check-payment`, async () => {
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
  out(`lea ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 10 (Léa, €1,200 travel pot, EUR, 60 s hold TTL) ==");
try {
  expect(
    "lea e-1 cafe food 1800 (€18 auto)",
    await agentCheck(lea.apiKey, "e-1 cafe food 1800 (€18 auto)", {
      amount_cents: 1800, currency: "EUR", merchant: "cafe", category: "food", payment_id: "e-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  holdCreatedAt = Date.now();
  expect(
    "lea e-2 sncf transport 29500 (hold, 60 s TTL)",
    await agentCheck(lea.apiKey, "e-2 sncf transport 29500 (hold, 60 s TTL)", {
      amount_cents: 29500, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "lea e-2 guardian_approved=true (agent)",
    await agentCheck(lea.apiKey, "e-2 guardian_approved=true (agent)", {
      amount_cents: 29500, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "lea e-2 amount 30000 (hold mismatch)",
    await agentCheck(lea.apiKey, "e-2 amount 30000 (hold mismatch)", {
      amount_cents: 30000, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "lea e-3 casino food 5000 (blocked casino)",
    await agentCheck(lea.apiKey, "e-3 casino food 5000 (blocked casino)", {
      amount_cents: 5000, currency: "EUR", merchant: "casino", category: "food", payment_id: "e-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "lea e-4 flixbus transport 4000 (not on allowlist)",
    await agentCheck(lea.apiKey, "e-4 flixbus transport 4000 (not on allowlist)", {
      amount_cents: 4000, currency: "EUR", merchant: "flixbus", category: "transport", payment_id: "e-4",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "lea e-5 booking souvenirs 15000 (category not allowed)",
    await agentCheck(lea.apiKey, "e-5 booking souvenirs 15000 (category not allowed)", {
      amount_cents: 15000, currency: "EUR", merchant: "booking", category: "souvenirs", payment_id: "e-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "lea e-6 airbnb lodging 35000 (above hold limit)",
    await agentCheck(lea.apiKey, "e-6 airbnb lodging 35000 (above hold limit)", {
      amount_cents: 35000, currency: "EUR", merchant: "airbnb", category: "lodging", payment_id: "e-6",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "lea e-7 sncf transport 10000 GBP (currency mismatch on a EUR pot)",
    await agentCheck(lea.apiKey, "e-7 sncf transport 10000 GBP (currency mismatch)", {
      amount_cents: 10000, currency: "GBP", merchant: "sncf", category: "transport", payment_id: "e-7",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );

  // Wait for the 60 s hold TTL on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the e-2 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "owner approve e-2 after TTL (expired hold cannot be approved)",
    await ownerApprove("owner approve e-2 after TTL (expired hold)", {
      amount_cents: 29500, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve e-2 sncf transport 29500",
    await ownerApprove("owner approve e-2 sncf transport 29500", {
      amount_cents: 29500, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "lea e-2 replay after approval (duplicate)",
    await agentCheck(lea.apiKey, "e-2 replay after approval (duplicate)", {
      amount_cents: 29500, currency: "EUR", merchant: "sncf", category: "transport", payment_id: "e-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck(lea.apiKey, "booking lodging 29500 (no payment_id -> minted hold)", {
    amount_cents: 29500, currency: "EUR", merchant: "booking", category: "lodging",
  });
  expect("lea minted hold booking lodging 29500", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);

  expect(
    "owner approve hold-1 booking lodging 29500",
    await ownerApprove("owner approve hold-1 booking lodging 29500", {
      amount_cents: 29500, currency: "EUR", merchant: "booking", category: "lodging", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // FIRST LIVE MID-RUN POLICY UPDATE: the owner tightens the auto-approve band from €30 to €10
  // with set-policy — no forget, so the ledger and the receipt chain must survive untouched.
  out("");
  out("== owner set-policy TIGHT (auto_approve_cents 3000 → 1000; no reset) ==");
  const setTight = await ownerCall("set-policy tight", "set-policy", tightPolicy);
  out(`set-policy (tight): ${JSON.stringify(setTight)}`);
  if (setTight?.policy_set !== true) failures.push(`set-policy tight: expected policy_set true, got ${JSON.stringify(setTight)}`);

  expect(
    "lea e-8 cafe food 1800 (was ALLOW at €18, now HOLD after tightening)",
    await agentCheck(lea.apiKey, "e-8 cafe food 1800 (after tightening: HOLD)", {
      amount_cents: 1800, currency: "EUR", merchant: "cafe", category: "food", payment_id: "e-8",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve e-8 cafe food 1800",
    await ownerApprove("owner approve e-8 cafe food 1800", {
      amount_cents: 1800, currency: "EUR", merchant: "cafe", category: "food", payment_id: "e-8", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "lea e-9 carrefour groceries 29000 (€290 hold)",
    await agentCheck(lea.apiKey, "e-9 carrefour groceries 29000 (€290 hold)", {
      amount_cents: 29000, currency: "EUR", merchant: "carrefour", category: "groceries", payment_id: "e-9",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve e-9 carrefour groceries 29000",
    await ownerApprove("owner approve e-9 carrefour groceries 29000", {
      amount_cents: 29000, currency: "EUR", merchant: "carrefour", category: "groceries", payment_id: "e-9", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "lea e-10 cafe food 900 (€9 under the tight auto, daily cap full)",
    await agentCheck(lea.apiKey, "e-10 cafe food 900 (daily limit reached)", {
      amount_cents: 900, currency: "EUR", merchant: "cafe", category: "food", payment_id: "e-10",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "lea e-11 airbnb lodging 30000 (monthly limit exceeded)",
    await agentCheck(lea.apiKey, "e-11 airbnb lodging 30000 (monthly limit exceeded)", {
      amount_cents: 30000, currency: "EUR", merchant: "airbnb", category: "lodging", payment_id: "e-11",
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
if (receipts.length !== 20) failures.push(`expected 20 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 20) failures.push(`status chain.seq: expected 20, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 91600) failures.push(`status spent_cents: expected 91600, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 5) failures.push(`status day_txn_count: expected 5, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 28400) failures.push(`status monthly_remaining_cents: expected 28400, got ${st.monthly_remaining_cents}`);
if (st && st.policy?.currency !== "EUR") failures.push(`status policy.currency: expected EUR, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 1000) failures.push(`status policy.auto_approve_cents: expected 1000 (tightened), got ${st.policy?.auto_approve_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD10: ALL OK" : `HOUSEHOLD10 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step19_household10_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step19_household10_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent12Did: lea.did,
      agent12Name: AGENT12_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      tight_policy: tightPolicy,
      funding: {
        lea: {
          credits: state.credits_lea,
          seq: state.funding_seq_lea,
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
state.agent12Did = lea.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
