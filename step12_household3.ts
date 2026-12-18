/**
 * Step 12 — third household member DID (org-owned agent "Kavach Guard — Rohan", a teen
 * allowance card with its own tighter policy).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step12_household3.ts
 *
 * Creates a third org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 3,500 credits from the tenant
 * balance, grants it `pausevault::check-payment` v0.1.1 only, installs the teen-allowance
 * policy (`contract/examples/policy_teen.json`: auto ≤ £5, hold to £15, £40 monthly cap,
 * 3 txns/day) and runs nine delegated checks against the live vault:
 *   ALLOW (auto), HOLD, BLOCK merchant_blocked, BLOCK amount_above_hold_limit,
 *   BLOCK category_not_allowed, HOLD approval_requires_owner (agent self-approve refused),
 *   two more ALLOWs, then BLOCK daily_limit_reached.
 *
 * Writes: proof/step12_household3_run.log, proof/step12_household3_state.json
 * Idempotent: an existing T3N_AGENT3_DID is reused; funding is recorded in .step12_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step12_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT3_NAME = "Kavach Guard — Rohan";
const AGENT3_CREDITS = 3500;
const POLICY_FILE = `${REPO}/contract/examples/policy_teen.json`;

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
out("== Step 12 — household 3 agent DID (Kavach Guard — Rohan, teen allowance) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the third org-owned agent.
let agent3Did = rt.T3N_AGENT3_DID;
if (!agent3Did) {
  const created: any = await t3n.createAgent(orgDid, AGENT3_NAME);
  agent3Did = created.agentDid?.value ?? String(created.agentDid);
  rt.T3N_AGENT3_DID = agent3Did;
  rt.T3N_AGENT3_API_KEY = created.apiKey;
  rt.T3N_AGENT3_KEY_ID = created.keyId;
  writeRT(rt);
  out(`created agent: ${agent3Did} (${AGENT3_NAME}), keyId ${created.keyId}`);
} else {
  out(`reusing agent: ${agent3Did}`);
}
const agent3Key = rt.T3N_AGENT3_API_KEY;
if (!agent3Key) throw new Error("missing T3N_AGENT3_API_KEY");

// 2. Fund once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded) {
  const seq: any = await t3n.fundAgent(agent3Did, toBaseUnits(AGENT3_CREDITS), {
    note: "Kavach household 3 (Rohan, teen allowance) agent credit",
  });
  state.funded = true;
  state.fundingSeq = seq?.seqNo ?? seq;
  state.credits = AGENT3_CREDITS;
  out(`funded ${AGENT3_CREDITS} credits (seq ${state.fundingSeq})`);
} else {
  out(`already funded ${state.credits} credits (seq ${state.fundingSeq})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: agent3 may call pausevault::check-payment v0.1.1 only.
const doc: any = await t3n.getMemberDelegation();
const has = (doc.grants ?? []).some(
  (g: any) => g.grantee === agent3Did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
);
if (!has) {
  await t3n.memberDelegationUpdate({
    grants: [
      ...(doc.grants ?? []),
      { grantee: agent3Did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version },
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

// 4. Reset the vault (owner forget + set-policy with the teen-allowance policy).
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
out("== reset vault (owner forget + set-policy policy_teen.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Nine delegated checks as agent3 (receipts continue the tenant's vault chain).

const receipts: Receipt[] = [];
const failures: string[] = [];

async function agent3Check(label: string, input: unknown): Promise<any> {
  const res = await withRetry("agent3 check-payment", async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: agent3Key,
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
out("== checks as household 3 (Kavach Guard — Rohan, teen allowance) ==");
try {
  expect(
    "h3-1 tfl transport 350",
    await agent3Check("h3-1 tfl transport 350", {
      amount_cents: 350, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "h3-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h3-2 school-fees education 1200 (hold)",
    await agent3Check("h3-2 school-fees education 1200", {
      amount_cents: 1200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "h3-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "h3-3 vape-shop groceries 600 (blocked merchant)",
    await agent3Check("h3-3 vape-shop groceries 600", {
      amount_cents: 600, currency: "GBP", merchant: "vape-shop", category: "groceries", payment_id: "h3-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "h3-4 tesco groceries 1600 (above hold limit)",
    await agent3Check("h3-4 tesco groceries 1600", {
      amount_cents: 1600, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h3-4",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "h3-5 tesco entertainment 300 (category not allowed)",
    await agent3Check("h3-5 tesco entertainment 300", {
      amount_cents: 300, currency: "GBP", merchant: "tesco", category: "entertainment", payment_id: "h3-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "h3-6 agent3 self-approve on pending h3-2",
    await agent3Check("h3-6 h3-2 replay with guardian_approved=true", {
      amount_cents: 1200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "h3-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "h3-7 tesco groceries 400",
    await agent3Check("h3-7 tesco groceries 400", {
      amount_cents: 400, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h3-7",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h3-8 sainsburys groceries 400",
    await agent3Check("h3-8 sainsburys groceries 400", {
      amount_cents: 400, currency: "GBP", merchant: "sainsburys", category: "groceries", payment_id: "h3-8",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h3-9 tfl transport 400 (daily limit reached)",
    await agent3Check("h3-9 tfl transport 400", {
      amount_cents: 400, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "h3-9",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
} catch (e: any) {
  failures.push(`agent3 call failed: ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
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
if (receipts.length !== 9) failures.push(`expected 9 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 9) failures.push(`status chain.seq: expected 9, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD3: ALL OK" : `HOUSEHOLD3 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step12_household3_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step12_household3_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent3Did,
      agent3Name: AGENT3_NAME,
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
state.agent3Did = agent3Did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
