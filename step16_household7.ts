/**
 * Step 16 — household 7: NANI'S CARE POT — two org-owned agents ("Kavach Guard — Nani" and
 * "Kavach Guard — Carer") sharing ONE care policy and ONE ledger, with a 60 s hold TTL.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step16_household7.ts
 *
 * Creates two more org-owned agent DIDs under Kavach Labs (each with its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds each 3,000 credits from the tenant
 * balance, grants each `pausevault::check-payment` v0.1.1 only, installs the care-pot policy
 * (`contract/examples/policy_care.json`: auto ≤ £10, hold to £45, £90 monthly care pot,
 * 6 payments/day across both agents, six-merchant allowlist, gift-cards / crypto-exchange /
 * bet365 blocked, 60 s hold TTL) and runs eighteen live checks against the vault:
 *   nani  n-1 tesco groceries 850           ALLOW auto_approve
 *   carer pharmacy2u pharmacy 1200          HOLD  -> MINTED hold id "hold-1" (no payment_id given)
 *   nani  hold-1 guardian_approved=true     HOLD  approval_requires_owner (agent cannot self-approve)
 *   owner approve hold-1                    ALLOW guardian_approved
 *   nani  hold-1 replay                     BLOCK duplicate_payment
 *   carer n-3 tesco groceries 950           ALLOW auto_approve
 *   nani  n-4 helping-hands care 3200       HOLD  guardian_approval_required (60 s TTL)
 *   carer n-4 same id, 3300                 BLOCK hold_mismatch
 *   carer n-5 gift-cards care 1000          BLOCK merchant_blocked
 *   nani  n-6 amazon pharmacy 1500          BLOCK merchant_not_allowed
 *   carer n-7 boots cosmetics 900           BLOCK category_not_allowed
 *   nani  n-8 helping-hands care 5000       BLOCK amount_above_hold_limit
 *   nani  n-4 re-check after 60 s TTL       HOLD  guardian_approval_required, hold_expired (renewed)
 *   owner approve n-4                       ALLOW guardian_approved
 *   carer n-9 tfl transport 700             ALLOW auto_approve
 *   nani  n-10 boots pharmacy 1000          ALLOW auto_approve (6th charge today = shared cap)
 *   carer n-11 octopus-energy utilities 900 BLOCK daily_limit_reached
 *   nani  n-12 boots pharmacy 2000          BLOCK monthly_limit_exceeded (shared £90 pot)
 *
 * Writes: proof/step16_household7_run.log, proof/step16_household7_state.json
 * Idempotent: existing T3N_AGENT8_DID / T3N_AGENT9_DID are reused; funding is recorded in
 * .step16_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step16_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT8_NAME = "Kavach Guard — Nani";
const AGENT9_NAME = "Kavach Guard — Carer";
const AGENT_CREDITS = 3000;
const POLICY_FILE = `${REPO}/contract/examples/policy_care.json`;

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
out("== Step 16 — household 7: Nani's care pot, two agents (Kavach Guard — Nani + Kavach Guard — Carer) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the two org-owned agents of household 7.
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

const nani = await ensureAgent("T3N_AGENT8_DID", "T3N_AGENT8_API_KEY", "T3N_AGENT8_KEY_ID", AGENT8_NAME);
const carer = await ensureAgent("T3N_AGENT9_DID", "T3N_AGENT9_API_KEY", "T3N_AGENT9_KEY_ID", AGENT9_NAME);
if (!nani.apiKey || !carer.apiKey) throw new Error("missing agent API key in runtime env");

// 2. Fund each agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
for (const [key, agent, note] of [
  ["nani", nani, "Kavach household 7 (Nani) care-pot agent credit"],
  ["carer", carer, "Kavach household 7 (Carer) care-pot agent credit"],
] as const) {
  const fkey = `funded_${key}`;
  if (!state[fkey]) {
    const seq: any = await t3n.fundAgent(agent.did, toBaseUnits(AGENT_CREDITS), { note });
    state[fkey] = true;
    state[`funding_seq_${key}`] = seq?.seqNo ?? seq;
    state[`credits_${key}`] = AGENT_CREDITS;
    fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    out(`funded ${AGENT_CREDITS} credits to ${key} ${agent.did} (seq ${state[`funding_seq_${key}`]})`);
  } else {
    out(`already funded ${state[`credits_${key}`]} credits to ${key} (seq ${state[`funding_seq_${key}`]})`);
  }
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: both agents may call pausevault::check-payment v0.1.1 only.
//
// Platform finding (live, 2026-12-19): the member-delegation document allows at most 10
// delegatees — with agents 1–7 + tenant + org (10) already present, Nani took the 10th slot
// and the 11th (Carer) was refused: "delegatees exceeds maximum of 10 entries". The two
// onboarding-era org → user/contracts profile-read grants (same delegatee) are therefore
// retired to make room for the carer; no vault flow calls user/contracts.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  const want = [
    ["Nani", nani.did],
    ["Carer", carer.did],
  ].filter(([, did]) => !has(did));
  if (want.length === 0) {
    out(`grants already present: Nani + Carer → check-payment v${version}`);
    return;
  }
  const beforeRows = grants.length;
  grants = grants.filter((g: any) => g.grantee !== orgDid);
  if (grants.length !== beforeRows) {
    out(`retired ${beforeRows - grants.length} org profile-read grant row(s) to stay under the 10-delegatee cap`);
  }
  for (const [label, did] of want) {
    grants.push({ grantee: did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
    out(`granted: ${label} → check-payment v${version} on pausevault`);
  }
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the care-pot policy).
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
out("== reset vault (owner forget + set-policy policy_care.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Eighteen evaluated checks, alternating the two agents (receipts continue the tenant's chain).

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(agent: "nani" | "carer", apiKey: string, label: string, input: unknown): Promise<any> {
  const res = await withRetry(`${agent} check-payment`, async () => {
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
  out(`${agent} ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 7 (Nani + Carer, one care pot, 60 s hold TTL) ==");
try {
  expect(
    "nani n-1 tesco groceries 850",
    await agentCheck("nani", nani.apiKey, "n-1 tesco groceries 850", {
      amount_cents: 850, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "n-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck("carer", carer.apiKey, "pharmacy2u pharmacy 1200 (no payment_id -> minted hold)", {
    amount_cents: 1200, currency: "GBP", merchant: "pharmacy2u", category: "pharmacy",
  });
  expect("carer minted hold pharmacy2u pharmacy 1200", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);

  expect(
    "nani hold-1 guardian_approved=true (delegated self-approve)",
    await agentCheck("nani", nani.apiKey, "hold-1 guardian_approved=true (agent)", {
      amount_cents: 1200, currency: "GBP", merchant: "pharmacy2u", category: "pharmacy", payment_id: "hold-1", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve hold-1 pharmacy2u pharmacy 1200",
    await ownerApprove("owner approve hold-1 pharmacy2u pharmacy 1200", {
      amount_cents: 1200, currency: "GBP", merchant: "pharmacy2u", category: "pharmacy", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "nani hold-1 replay after approval (duplicate)",
    await agentCheck("nani", nani.apiKey, "hold-1 replay after approval (duplicate)", {
      amount_cents: 1200, currency: "GBP", merchant: "pharmacy2u", category: "pharmacy", payment_id: "hold-1",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );
  expect(
    "carer n-3 tesco groceries 950",
    await agentCheck("carer", carer.apiKey, "n-3 tesco groceries 950", {
      amount_cents: 950, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "n-3",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  holdCreatedAt = Date.now();
  expect(
    "nani n-4 helping-hands care 3200 (hold, 60 s TTL)",
    await agentCheck("nani", nani.apiKey, "n-4 helping-hands care 3200 (hold, 60 s TTL)", {
      amount_cents: 3200, currency: "GBP", merchant: "helping-hands", category: "care", payment_id: "n-4",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "carer n-4 amount 3300 (hold mismatch)",
    await agentCheck("carer", carer.apiKey, "n-4 amount 3300 (hold mismatch)", {
      amount_cents: 3300, currency: "GBP", merchant: "helping-hands", category: "care", payment_id: "n-4",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "carer n-5 gift-cards care 1000 (blocked merchant)",
    await agentCheck("carer", carer.apiKey, "n-5 gift-cards care 1000 (blocked merchant)", {
      amount_cents: 1000, currency: "GBP", merchant: "gift-cards", category: "care", payment_id: "n-5",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "nani n-6 amazon pharmacy 1500 (not in allowlist)",
    await agentCheck("nani", nani.apiKey, "n-6 amazon pharmacy 1500 (not in allowlist)", {
      amount_cents: 1500, currency: "GBP", merchant: "amazon", category: "pharmacy", payment_id: "n-6",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "carer n-7 boots cosmetics 900 (category not allowed)",
    await agentCheck("carer", carer.apiKey, "n-7 boots cosmetics 900 (category not allowed)", {
      amount_cents: 900, currency: "GBP", merchant: "boots", category: "cosmetics", payment_id: "n-7",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "nani n-8 helping-hands care 5000 (above hold limit)",
    await agentCheck("nani", nani.apiKey, "n-8 helping-hands care 5000 (above hold limit)", {
      amount_cents: 5000, currency: "GBP", merchant: "helping-hands", category: "care", payment_id: "n-8",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );

  // Wait for the 60 s hold TTL to elapse on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the n-4 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "nani n-4 replay after TTL (hold expired, renewed)",
    await agentCheck("nani", nani.apiKey, "n-4 replay after TTL (hold expired, renewed)", {
      amount_cents: 3200, currency: "GBP", merchant: "helping-hands", category: "care", payment_id: "n-4",
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve n-4 helping-hands care 3200",
    await ownerApprove("owner approve n-4 helping-hands care 3200", {
      amount_cents: 3200, currency: "GBP", merchant: "helping-hands", category: "care", payment_id: "n-4", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "carer n-9 tfl transport 700",
    await agentCheck("carer", carer.apiKey, "n-9 tfl transport 700", {
      amount_cents: 700, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "n-9",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "nani n-10 boots pharmacy 1000 (6th charge today)",
    await agentCheck("nani", nani.apiKey, "n-10 boots pharmacy 1000 (6th charge today)", {
      amount_cents: 1000, currency: "GBP", merchant: "boots", category: "pharmacy", payment_id: "n-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "carer n-11 octopus-energy utilities 900 (shared daily limit)",
    await agentCheck("carer", carer.apiKey, "n-11 octopus-energy utilities 900 (shared daily limit)", {
      amount_cents: 900, currency: "GBP", merchant: "octopus-energy", category: "utilities", payment_id: "n-11",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "nani n-12 boots pharmacy 2000 (shared monthly limit)",
    await agentCheck("nani", nani.apiKey, "n-12 boots pharmacy 2000 (shared monthly limit)", {
      amount_cents: 2000, currency: "GBP", merchant: "boots", category: "pharmacy", payment_id: "n-12",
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
if (st && st.spent_cents !== 7900) failures.push(`status spent_cents: expected 7900, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 6) failures.push(`status day_txn_count: expected 6, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 1100) failures.push(`status monthly_remaining_cents: expected 1100, got ${st.monthly_remaining_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD7: ALL OK" : `HOUSEHOLD7 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step16_household7_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step16_household7_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent8Did: nani.did,
      agent8Name: AGENT8_NAME,
      agent9Did: carer.did,
      agent9Name: AGENT9_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        nani: { credits: state.credits_nani, seq: state.funding_seq_nani },
        carer: { credits: state.credits_carer, seq: state.funding_seq_carer },
      },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent8Did = nani.did;
state.agent9Did = carer.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
