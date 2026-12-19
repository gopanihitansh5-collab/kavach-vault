/**
 * Step 15 — household 6: a SHARED FAMILY VAULT — two distinct org-owned payment agents
 * ("Kavach Guard — Mum" and "Kavach Guard — Dad") acting under ONE guardian policy and ONE
 * shared ledger, so the monthly budget and the daily count are enforced across both agents.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step15_household6.ts
 *
 * Creates two org-owned agent DIDs under Kavach Labs (each with its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds each 3,000 credits from the tenant
 * balance, grants each `pausevault::check-payment` v0.1.1 only, installs the shared family
 * policy (`contract/examples/policy_family.json`: auto ≤ £12, hold to £50, £120 monthly cap,
 * 8 txns/day across the household, six-merchant allowlist, bet365 / casino / crypto-exchange
 * blocked, 1 h hold TTL) and runs fifteen evaluated checks against the live vault, alternating
 * the two agents:
 *   Mum  f-1 tesco groceries 900        ALLOW (auto)
 *   Dad  f-2 sainsburys groceries 1150  ALLOW (auto)
 *   Mum  f-3 amazon household 3000      HOLD (guardian_approval_required; pending hold)
 *   Dad  f-3 guardian_approved=true     HOLD approval_requires_owner (a sibling agent cannot approve)
 *   owner approves f-3                  ALLOW guardian_approved (self-call; shared ledger +3000)
 *   Mum  f-3 replay                     BLOCK duplicate_payment
 *   Dad  f-4 bet365 bills 1000          BLOCK merchant_blocked
 *   Mum  f-5 amazon household 5500      BLOCK amount_above_hold_limit
 *   Mum  f-6 octopus-energy utilities   ALLOW (auto)
 *   Dad  f-7 tfl transport 850          ALLOW (auto)
 *   Mum  f-8 boots kids 1100            ALLOW (auto)
 *   Dad  f-9 tesco groceries 1100       ALLOW (auto)
 *   Mum  f-10 tesco groceries 1100      ALLOW (auto; 8th charge today = shared daily cap)
 *   Dad  f-11 sainsburys groceries 900  BLOCK daily_limit_reached (cap filled by both agents)
 *   Mum  f-12 amazon household 2000     BLOCK monthly_limit_exceeded (shared £120 budget)
 *
 * Writes: proof/step15_household6_run.log, proof/step15_household6_state.json
 * Idempotent: existing T3N_AGENT6_DID / T3N_AGENT7_DID are reused; funding is recorded in
 * .step15_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step15_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT6_NAME = "Kavach Guard — Mum";
const AGENT7_NAME = "Kavach Guard — Dad";
const AGENT_CREDITS = 3000;
const POLICY_FILE = `${REPO}/contract/examples/policy_family.json`;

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
out("== Step 15 — household 6: shared family vault, two agents (Kavach Guard — Mum + Kavach Guard — Dad) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the two org-owned agents of household 6.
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

const mum = await ensureAgent("T3N_AGENT6_DID", "T3N_AGENT6_API_KEY", "T3N_AGENT6_KEY_ID", AGENT6_NAME);
const dad = await ensureAgent("T3N_AGENT7_DID", "T3N_AGENT7_API_KEY", "T3N_AGENT7_KEY_ID", AGENT7_NAME);
if (!mum.apiKey || !dad.apiKey) throw new Error("missing agent API key in runtime env");

// 2. Fund each agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
for (const [key, agent, note] of [
  ["agent6", mum, "Kavach household 6 (Mum) agent credit"],
  ["agent7", dad, "Kavach household 6 (Dad) agent credit"],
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
async function ensureGrant(granteeDid: string, label: string): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  const has = (doc.grants ?? []).some(
    (g: any) => g.grantee === granteeDid && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
  );
  if (has) {
    out(`grant already present: ${label} → check-payment v${version}`);
    return;
  }
  await t3n.memberDelegationUpdate({
    grants: [
      ...(doc.grants ?? []),
      { grantee: granteeDid, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version },
    ],
    discover_dids: doc.discover_dids ?? [],
  });
  out(`granted: ${label} → check-payment v${version} on pausevault`);
}
await ensureGrant(mum.did, "Mum");
await ensureGrant(dad.did, "Dad");
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the shared family policy).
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
out("== reset vault (owner forget + set-policy policy_family.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Fifteen evaluated checks, alternating the two agents (receipts continue the tenant's chain).

const receipts: Receipt[] = [];
const failures: string[] = [];

async function agentCheck(agent: "mum" | "dad", apiKey: string, label: string, input: unknown): Promise<any> {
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
out("== checks as household 6 (two agents, one policy, one shared ledger) ==");
try {
  expect(
    "mum f-1 tesco groceries 900",
    await agentCheck("mum", mum.apiKey, "f-1 tesco groceries 900", {
      amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "f-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "dad f-2 sainsburys groceries 1150",
    await agentCheck("dad", dad.apiKey, "f-2 sainsburys groceries 1150", {
      amount_cents: 1150, currency: "GBP", merchant: "sainsburys", category: "groceries", payment_id: "f-2",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "mum f-3 amazon household 3000 (hold)",
    await agentCheck("mum", mum.apiKey, "f-3 amazon household 3000 (hold)", {
      amount_cents: 3000, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-3",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "dad f-3 guardian_approved=true (sibling agent)",
    await agentCheck("dad", dad.apiKey, "f-3 guardian_approved=true (sibling agent)", {
      amount_cents: 3000, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-3", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve f-3 amazon household 3000",
    await ownerApprove("owner approve f-3 amazon household 3000", {
      amount_cents: 3000, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-3", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "mum f-3 replay after approval (duplicate)",
    await agentCheck("mum", mum.apiKey, "f-3 replay after approval (duplicate)", {
      amount_cents: 3000, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-3",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );
  expect(
    "dad f-4 bet365 bills 1000 (blocked merchant)",
    await agentCheck("dad", dad.apiKey, "f-4 bet365 bills 1000 (blocked merchant)", {
      amount_cents: 1000, currency: "GBP", merchant: "bet365", category: "bills", payment_id: "f-4",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "mum f-5 amazon household 5500 (above hold limit)",
    await agentCheck("mum", mum.apiKey, "f-5 amazon household 5500 (above hold limit)", {
      amount_cents: 5500, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-5",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "mum f-6 octopus-energy utilities 1000",
    await agentCheck("mum", mum.apiKey, "f-6 octopus-energy utilities 1000", {
      amount_cents: 1000, currency: "GBP", merchant: "octopus-energy", category: "utilities", payment_id: "f-6",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "dad f-7 tfl transport 850",
    await agentCheck("dad", dad.apiKey, "f-7 tfl transport 850", {
      amount_cents: 850, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "f-7",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "mum f-8 boots kids 1100",
    await agentCheck("mum", mum.apiKey, "f-8 boots kids 1100", {
      amount_cents: 1100, currency: "GBP", merchant: "boots", category: "kids", payment_id: "f-8",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "dad f-9 tesco groceries 1100",
    await agentCheck("dad", dad.apiKey, "f-9 tesco groceries 1100", {
      amount_cents: 1100, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "f-9",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "mum f-10 tesco groceries 1100 (8th charge today)",
    await agentCheck("mum", mum.apiKey, "f-10 tesco groceries 1100 (8th charge today)", {
      amount_cents: 1100, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "f-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "dad f-11 sainsburys groceries 900 (shared daily limit)",
    await agentCheck("dad", dad.apiKey, "f-11 sainsburys groceries 900 (shared daily limit)", {
      amount_cents: 900, currency: "GBP", merchant: "sainsburys", category: "groceries", payment_id: "f-11",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "mum f-12 amazon household 2000 (shared monthly limit)",
    await agentCheck("mum", mum.apiKey, "f-12 amazon household 2000 (shared monthly limit)", {
      amount_cents: 2000, currency: "GBP", merchant: "amazon", category: "household", payment_id: "f-12",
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
if (receipts.length !== 15) failures.push(`expected 15 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 15) failures.push(`status chain.seq: expected 15, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 10200) failures.push(`status spent_cents: expected 10200, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 8) failures.push(`status day_txn_count: expected 8, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 1800) failures.push(`status monthly_remaining_cents: expected 1800, got ${st.monthly_remaining_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD6: ALL OK" : `HOUSEHOLD6 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step15_household6_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step15_household6_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent6Did: mum.did,
      agent6Name: AGENT6_NAME,
      agent7Did: dad.did,
      agent7Name: AGENT7_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        agent6: { credits: state.credits_agent6, seq: state.funding_seq_agent6 },
        agent7: { credits: state.credits_agent7, seq: state.funding_seq_agent7 },
      },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent6Did = mum.did;
state.agent7Did = dad.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
