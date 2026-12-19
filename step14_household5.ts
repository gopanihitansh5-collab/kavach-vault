/**
 * Step 14 — fifth household member DID (org-owned agent "Kavach Guard — Grandad", an elder
 * scam-shield card: small auto-approve band, four scam-typical blocked merchants, a six-merchant
 * allowlist and a 4-payments-per-day cap).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step14_household5.ts
 *
 * Creates a fifth org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 3,500 credits from the tenant
 * balance, grants it `pausevault::check-payment` v0.1.1 only, installs the scam-shield policy
 * (`contract/examples/policy_senior.json`: auto ≤ £8, hold to £50, £200 monthly cap, 4 txns/day,
 * merchant allowlist, gift-cards / tech-support / prize-draw / crypto-exchange blocked) and runs
 * twelve delegated checks against the live vault:
 *   ALLOW (auto), HOLD, HOLD approval_requires_owner (agent self-approve refused),
 *   BLOCK merchant_blocked (gift-cards), BLOCK merchant_blocked (tech-support),
 *   BLOCK merchant_not_allowed, BLOCK category_not_allowed, BLOCK amount_above_hold_limit,
 *   ALLOW (auto), ALLOW (auto), ALLOW (auto, 4th txn today = daily limit), BLOCK daily_limit_reached.
 *
 * Writes: proof/step14_household5_run.log, proof/step14_household5_state.json
 * Idempotent: an existing T3N_AGENT5_DID is reused; funding is recorded in .step14_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step14_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT5_NAME = "Kavach Guard — Grandad";
const AGENT5_CREDITS = 3500;
const POLICY_FILE = `${REPO}/contract/examples/policy_senior.json`;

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
out("== Step 14 — household 5 agent DID (Kavach Guard — Grandad, elder scam-shield) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the fifth org-owned agent.
let agent5Did = rt.T3N_AGENT5_DID;
if (!agent5Did) {
  const created: any = await t3n.createAgent(orgDid, AGENT5_NAME);
  agent5Did = created.agentDid?.value ?? String(created.agentDid);
  rt.T3N_AGENT5_DID = agent5Did;
  rt.T3N_AGENT5_API_KEY = created.apiKey;
  rt.T3N_AGENT5_KEY_ID = created.keyId;
  writeRT(rt);
  out(`created agent: ${agent5Did} (${AGENT5_NAME}), keyId ${created.keyId}`);
} else {
  out(`reusing agent: ${agent5Did}`);
}
const agent5Key = rt.T3N_AGENT5_API_KEY;
if (!agent5Key) throw new Error("missing T3N_AGENT5_API_KEY");

// 2. Fund once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded) {
  const seq: any = await t3n.fundAgent(agent5Did, toBaseUnits(AGENT5_CREDITS), {
    note: "Kavach household 5 (Grandad, elder scam-shield) agent credit",
  });
  state.funded = true;
  state.fundingSeq = seq?.seqNo ?? seq;
  state.credits = AGENT5_CREDITS;
  out(`funded ${AGENT5_CREDITS} credits (seq ${state.fundingSeq})`);
} else {
  out(`already funded ${state.credits} credits (seq ${state.fundingSeq})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: agent5 may call pausevault::check-payment v0.1.1 only.
const doc: any = await t3n.getMemberDelegation();
const has = (doc.grants ?? []).some(
  (g: any) => g.grantee === agent5Did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
);
if (!has) {
  await t3n.memberDelegationUpdate({
    grants: [
      ...(doc.grants ?? []),
      { grantee: agent5Did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version },
    ],
    discover_dids: doc.discover_dids ?? [],
  });
  out("granted: check-payment v" + version + " on pausevault");
} else {
  out("grant already present: check-payment");
}
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the scam-shield policy).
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
out("== reset vault (owner forget + set-policy policy_senior.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Twelve delegated checks as agent5 (receipts continue the tenant's vault chain).

const receipts: Receipt[] = [];
const failures: string[] = [];

async function agent5Check(label: string, input: unknown): Promise<any> {
  const res = await withRetry("agent5 check-payment", async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: agent5Key,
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
out("== checks as household 5 (Kavach Guard — Grandad, elder scam-shield) ==");
try {
  expect(
    "h5-1 tesco groceries 650",
    await agent5Check("h5-1 tesco groceries 650", {
      amount_cents: 650, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h5-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h5-2 boots health 1450 (hold)",
    await agent5Check("h5-2 boots health 1450 (hold)", {
      amount_cents: 1450, currency: "GBP", merchant: "boots", category: "health", payment_id: "h5-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "h5-2 guardian_approved=true (agent self-approve)",
    await agent5Check("h5-2 guardian_approved=true (agent)", {
      amount_cents: 1450, currency: "GBP", merchant: "boots", category: "health", payment_id: "h5-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "h5-3 gift-cards bills 2000 (scam merchant blocked)",
    await agent5Check("h5-3 gift-cards bills 2000 (blocked)", {
      amount_cents: 2000, currency: "GBP", merchant: "gift-cards", category: "bills", payment_id: "h5-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "h5-4 tech-support bills 3000 (scam merchant blocked)",
    await agent5Check("h5-4 tech-support bills 3000 (blocked)", {
      amount_cents: 3000, currency: "GBP", merchant: "tech-support", category: "bills", payment_id: "h5-4",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "h5-5 cornershop groceries 400 (not on allowlist)",
    await agent5Check("h5-5 cornershop groceries 400 (not allowed)", {
      amount_cents: 400, currency: "GBP", merchant: "cornershop", category: "groceries", payment_id: "h5-5",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "h5-6 tesco lottery 700 (category not allowed)",
    await agent5Check("h5-6 tesco lottery 700 (category)", {
      amount_cents: 700, currency: "GBP", merchant: "tesco", category: "lottery", payment_id: "h5-6",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "h5-7 tesco groceries 6000 (above hold limit)",
    await agent5Check("h5-7 tesco groceries 6000 (above hold limit)", {
      amount_cents: 6000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h5-7",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "h5-8 post-office bills 750",
    await agent5Check("h5-8 post-office bills 750", {
      amount_cents: 750, currency: "GBP", merchant: "post-office", category: "bills", payment_id: "h5-8",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h5-9 tfl transport 450",
    await agent5Check("h5-9 tfl transport 450", {
      amount_cents: 450, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "h5-9",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h5-10 sainsburys groceries 700 (4th txn today)",
    await agent5Check("h5-10 sainsburys groceries 700", {
      amount_cents: 700, currency: "GBP", merchant: "sainsburys", category: "groceries", payment_id: "h5-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h5-11 tesco groceries 500 (daily limit reached)",
    await agent5Check("h5-11 tesco groceries 500 (daily limit)", {
      amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h5-11",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
} catch (e: any) {
  failures.push(`agent5 call failed: ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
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
if (receipts.length !== 12) failures.push(`expected 12 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 12) failures.push(`status chain.seq: expected 12, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD5: ALL OK" : `HOUSEHOLD5 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step14_household5_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step14_household5_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent5Did,
      agent5Name: AGENT5_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: { credits: state.credits, seq: state.fundingSeq },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent5Did = agent5Did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
