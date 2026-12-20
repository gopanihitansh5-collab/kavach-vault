/**
 * Step 18 — household 9: PAPA'S PENSION POT — one org-owned agent ("Kavach Guard — Papa")
 * drawing on a ₹15,000/month household pot in INR (paise amounts), 60 s hold TTL.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step18_household9.ts
 *
 * The first INR household (every earlier policy was GBP): the same contract 1315 checks
 * `currency` against the policy, so a GBP request against an INR pot is a live
 * `currency_mismatch` block. Creates one more org-owned agent DID under Kavach Labs (its own
 * API key, stored in ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 4,500 credits
 * from the tenant balance, frees a delegatee slot on the tenant's member-delegation document
 * (full at 10 after step 17) by retiring household 2's agent (Kavach Guard — Amma; its 5 live
 * receipts stay pinned — every reason code it proved is re-proved by later households), grants
 * the new agent `pausevault::check-payment` v0.1.1 only, installs the INR policy
 * (`contract/examples/policy_inr_pot.json`: auto ≤ ₹500, hold ≤ ₹5,000, ₹15,000 monthly pot,
 * 4 payments/day, six-merchant allowlist, zerodha / dream11 / crypto-exchange / gift-cards
 * blocked, 60 s hold TTL) and runs eighteen live checks against the vault:
 *   papa p-1 bigbasket groceries 45000 (₹450)        ALLOW auto_approve
 *   papa p-2 lic bills 185000 (₹1,850)               HOLD  guardian_approval_required (hold, 60 s TTL)
 *   papa p-2 guardian_approved=true                   HOLD  approval_requires_owner (agent cannot self-approve)
 *   papa p-2 amount 190000                            BLOCK hold_mismatch
 *   papa p-3 dream11 food 200000 (₹2,000)             BLOCK merchant_blocked (betting app)
 *   papa p-4 ola transport 30000                          BLOCK merchant_not_allowed
 *   papa p-5 jio travel 60000                             BLOCK category_not_allowed
 *   papa p-6 lic bills 600000 (₹6,000)                BLOCK amount_above_hold_limit
 *   papa p-7 irctc transport 1200 GBP                 BLOCK currency_mismatch (INR pot, GBP request)
 *   owner   approve p-2 after the 60 s TTL            HOLD  guardian_approval_required, hold_expired
 *   owner   approve p-2 lic bills 185000              ALLOW guardian_approved
 *   papa p-2 replay after approval                    BLOCK duplicate_payment
 *   papa (no payment_id) school-fees education 450000 HOLD → MINTED hold-1
 *   owner   approve hold-1 school-fees education 450000 ALLOW guardian_approved
 *   papa p-8 swiggy food 480000 (₹4,800)              HOLD  guardian_approval_required
 *   owner   approve p-8 swiggy food 480000            ALLOW guardian_approved (day cap now full, 4)
 *   papa p-9 bigbasket groceries 40000 (₹400)         BLOCK daily_limit_reached
 *   papa p-10 irctc transport 400000 (₹4,000)         BLOCK monthly_limit_exceeded (₹15,000 pot)
 *
 * Writes: proof/step18_household9_run.log, proof/step18_household9_state.json
 * Idempotent: existing T3N_AGENT11_DID is reused; funding is recorded in .step18_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step18_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT11_NAME = "Kavach Guard — Papa";
const AGENT_CREDITS = 4500;
const POLICY_FILE = `${REPO}/contract/examples/policy_inr_pot.json`;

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
out("== Step 18 — household 9: Papa's pension pot, one agent (Kavach Guard — Papa), INR policy ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 9.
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

const papa = await ensureAgent("T3N_AGENT11_DID", "T3N_AGENT11_API_KEY", "T3N_AGENT11_KEY_ID", AGENT11_NAME);
if (!papa.apiKey) throw new Error("missing papa API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_papa) {
  const seq: any = await t3n.fundAgent(papa.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 9 (Papa, INR pension pot) agent credit — 14 delegated checks",
  });
  state.funded_papa = true;
  state.funding_seq_papa = seq?.seqNo ?? seq;
  state.credits_papa = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to papa ${papa.did} (seq ${state.funding_seq_papa})`);
} else {
  out(`already funded ${state.credits_papa} credits to papa (seq ${state.funding_seq_papa})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the papa agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents
// 1–10). Free ONE slot by retiring household 2's agent (Kavach Guard — Amma, T3N_AGENT2_DID):
// its 5 live receipts (step 10) stay pinned in the proof pack, and every reason code it
// proved is re-proved by later households. Then grant the new agent check-payment.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(papa.did)) {
    out(`grant already present: Papa → check-payment v${version}`);
    return;
  }
  const ammaDid = rt.T3N_AGENT2_DID;
  if (!ammaDid) throw new Error("missing T3N_AGENT2_DID in runtime env (expected household 2's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== ammaDid);
  if (grants.length === before) throw new Error("expected to retire household 2 (Amma) to free a delegatee slot");
  out(`retired ${before - grants.length} household-2 (Amma) grant row(s) to free a delegatee slot (cap: 10)`);
  grants.push({ grantee: papa.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Papa → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the INR policy).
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
out("== reset vault (owner forget + set-policy policy_inr_pot.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Eighteen evaluated checks as papa / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(apiKey: string, label: string, input: unknown): Promise<any> {
  const res = await withRetry(`papa check-payment`, async () => {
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
  out(`papa ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 9 (Papa, ₹15,000 pension pot, INR, 60 s hold TTL) ==");
try {
  expect(
    "papa p-1 bigbasket groceries 45000",
    await agentCheck(papa.apiKey, "p-1 bigbasket groceries 45000", {
      amount_cents: 45000, currency: "INR", merchant: "bigbasket", category: "groceries", payment_id: "p-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  holdCreatedAt = Date.now();
  expect(
    "papa p-2 lic bills 185000 (hold, 60 s TTL)",
    await agentCheck(papa.apiKey, "p-2 lic bills 185000 (hold, 60 s TTL)", {
      amount_cents: 185000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "papa p-2 guardian_approved=true (delegated self-approve)",
    await agentCheck(papa.apiKey, "p-2 guardian_approved=true (agent)", {
      amount_cents: 185000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "papa p-2 amount 190000 (hold mismatch)",
    await agentCheck(papa.apiKey, "p-2 amount 190000 (hold mismatch)", {
      amount_cents: 190000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "papa p-3 dream11 food 200000 (blocked betting app)",
    await agentCheck(papa.apiKey, "p-3 dream11 food 200000 (blocked merchant)", {
      amount_cents: 200000, currency: "INR", merchant: "dream11", category: "food", payment_id: "p-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "papa p-4 ola transport 30000 (not in allowlist)",
    await agentCheck(papa.apiKey, "p-4 ola transport 30000 (not in allowlist)", {
      amount_cents: 30000, currency: "INR", merchant: "ola", category: "transport", payment_id: "p-4",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "papa p-5 jio travel 60000 (category not allowed)",
    await agentCheck(papa.apiKey, "p-5 jio travel 60000 (category not allowed)", {
      amount_cents: 60000, currency: "INR", merchant: "jio", category: "travel", payment_id: "p-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "papa p-6 lic bills 600000 (above hold limit)",
    await agentCheck(papa.apiKey, "p-6 lic bills 600000 (above hold limit)", {
      amount_cents: 600000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-6",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "papa p-7 irctc transport 1200 GBP (currency mismatch on an INR pot)",
    await agentCheck(papa.apiKey, "p-7 irctc transport 1200 GBP (currency mismatch)", {
      amount_cents: 1200, currency: "GBP", merchant: "irctc", category: "transport", payment_id: "p-7",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );

  // Wait for the 60 s hold TTL on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the p-2 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "owner approve p-2 after TTL (expired hold cannot be approved)",
    await ownerApprove("owner approve p-2 after TTL (expired hold)", {
      amount_cents: 185000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve p-2 lic bills 185000",
    await ownerApprove("owner approve p-2 lic bills 185000", {
      amount_cents: 185000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "papa p-2 replay after approval (duplicate)",
    await agentCheck(papa.apiKey, "p-2 replay after approval (duplicate)", {
      amount_cents: 185000, currency: "INR", merchant: "lic", category: "bills", payment_id: "p-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck(papa.apiKey, "school-fees education 450000 (no payment_id -> minted hold)", {
    amount_cents: 450000, currency: "INR", merchant: "school-fees", category: "education",
  });
  expect("papa minted hold school-fees education 450000", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);

  expect(
    "owner approve hold-1 school-fees education 450000",
    await ownerApprove("owner approve hold-1 school-fees education 450000", {
      amount_cents: 450000, currency: "INR", merchant: "school-fees", category: "education", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "papa p-8 swiggy food 480000 (hold)",
    await agentCheck(papa.apiKey, "p-8 swiggy food 480000 (hold)", {
      amount_cents: 480000, currency: "INR", merchant: "swiggy", category: "food", payment_id: "p-8",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve p-8 swiggy food 480000",
    await ownerApprove("owner approve p-8 swiggy food 480000", {
      amount_cents: 480000, currency: "INR", merchant: "swiggy", category: "food", payment_id: "p-8", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "papa p-9 bigbasket groceries 40000 (daily limit reached)",
    await agentCheck(papa.apiKey, "p-9 bigbasket groceries 40000 (daily limit reached)", {
      amount_cents: 40000, currency: "INR", merchant: "bigbasket", category: "groceries", payment_id: "p-9",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "papa p-10 irctc transport 400000 (monthly limit exceeded)",
    await agentCheck(papa.apiKey, "p-10 irctc transport 400000 (monthly limit exceeded)", {
      amount_cents: 400000, currency: "INR", merchant: "irctc", category: "transport", payment_id: "p-10",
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
if (receipts.length !== 18) failures.push(`expected 18 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 18) failures.push(`status chain.seq: expected 18, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 1160000) failures.push(`status spent_cents: expected 1160000, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 4) failures.push(`status day_txn_count: expected 4, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 340000) failures.push(`status monthly_remaining_cents: expected 340000, got ${st.monthly_remaining_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD9: ALL OK" : `HOUSEHOLD9 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step18_household9_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step18_household9_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent11Did: papa.did,
      agent11Name: AGENT11_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        papa: {
          credits: state.credits_papa,
          seq: state.funding_seq_papa,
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
state.agent11Did = papa.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
