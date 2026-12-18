/**
 * Step 10 — second household member DID (org-owned agent "Kavach Guard — Amma").
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step10_household2.ts
 *
 * Creates a second org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 3,000 credits from the tenant
 * balance, grants it `pausevault::check-payment` v0.1.1 only, and runs five delegated checks
 * against the live vault (ALLOW, HOLD, BLOCK merchant, BLOCK above limit, self-approve refused).
 *
 * Writes: proof/step10_household2_run.log, proof/step10_household2_state.json
 * Idempotent: an existing T3N_AGENT2_DID is reused; funding is recorded in .step10_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step10_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT2_NAME = "Kavach Guard — Amma";
const AGENT2_CREDITS = 3000;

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
out("== Step 10 — household 2 agent DID (Kavach Guard — Amma) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the second org-owned agent.
let agent2Did = rt.T3N_AGENT2_DID;
if (!agent2Did) {
  const created: any = await t3n.createAgent(orgDid, AGENT2_NAME);
  agent2Did = created.agentDid?.value ?? String(created.agentDid);
  rt.T3N_AGENT2_DID = agent2Did;
  rt.T3N_AGENT2_API_KEY = created.apiKey;
  rt.T3N_AGENT2_KEY_ID = created.keyId;
  writeRT(rt);
  out(`created agent: ${agent2Did} (${AGENT2_NAME}), keyId ${created.keyId}`);
} else {
  out(`reusing agent: ${agent2Did}`);
}
const agent2Key = rt.T3N_AGENT2_API_KEY;
if (!agent2Key) throw new Error("missing T3N_AGENT2_API_KEY");

// 2. Fund once from the tenant balance.
if (!state.funded) {
  const before: any = await t3n.getBalance();
  const seq: any = await t3n.fundAgent(agent2Did, toBaseUnits(AGENT2_CREDITS), {
    note: "Kavach household 2 (Amma) agent credit",
  });
  const after: any = await t3n.getBalance();
  state.funded = true;
  state.fundingSeq = seq?.seqNo ?? seq;
  state.credits = AGENT2_CREDITS;
  out(
    `funded ${AGENT2_CREDITS} credits (seq ${state.fundingSeq}); tenant balance ${formatTokens(before.available)} → ${formatTokens(after.available)}`,
  );
} else {
  out(`already funded ${state.credits} credits (seq ${state.fundingSeq})`);
}

// 3. Delegation: agent2 may call pausevault::check-payment v0.1.1 only.
const doc: any = await t3n.getMemberDelegation();
const has = (doc.grants ?? []).some(
  (g: any) => g.grantee === agent2Did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
);
if (!has) {
  await t3n.memberDelegationUpdate({
    grants: [
      ...(doc.grants ?? []),
      { grantee: agent2Did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version },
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

// 4. Reset the vault (owner forget + set-policy) so the checks always start from chain seq 0.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PACE_MS = 4_000;
const RATE_WAIT_MS = 62_000;

async function ownerCall(label: string, function_name: string, input: unknown): Promise<any> {
  const out = await withRetry(label, async () => {
    const res = await t3n.executeAndDecode({
      contract_id: contractName,
      contract_version: version,
      function_name,
      input,
    } as any);
    await sleep(PACE_MS);
    return res;
  });
  return out;
}

out("");
out("== reset vault (owner forget + set-policy) ==");
const policy = JSON.parse(fs.readFileSync(`${REPO}/contract/examples/policy.json`, "utf8"));
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Five delegated checks as agent2 (receipts continue the tenant's vault chain).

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

const receipts: Receipt[] = [];
const failures: string[] = [];

async function agent2Check(label: string, input: unknown): Promise<any> {
  const label2 = label;
  const res = await withRetry("agent2 check-payment", async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: agent2Key,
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
  out(`${label2}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 2 (Kavach Guard — Amma) ==");
try {
  expect(
    "h2-1",
    await agent2Check("h2-1 tesco groceries 1250", {
      amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h2-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h2-2 hold",
    await agent2Check("h2-2 school-fees education 4200", {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "h2-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "h2-3 blocked merchant",
    await agent2Check("h2-3 bet365 groceries 900", {
      amount_cents: 900, currency: "GBP", merchant: "bet365", category: "groceries", payment_id: "h2-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "h2-4 above hold limit",
    await agent2Check("h2-4 tesco groceries 12000", {
      amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h2-4",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "h2-5 agent2 self-approve on pending h2-2",
    await agent2Check("h2-5 h2-2 replay with guardian_approved=true", {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "h2-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
} catch (e: any) {
  failures.push(`agent2 call failed: ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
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
if (receipts.length !== 5) failures.push(`expected 5 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 5) failures.push(`status chain.seq: expected 5, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD2: ALL OK" : `HOUSEHOLD2 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step10_household2_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step10_household2_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent2Did,
      agent2Name: AGENT2_NAME,
      org: orgDid,
      contract: contractName,
      version,
      funding: { credits: state.credits, seq: state.fundingSeq },
      receipts,
      status: st ?? null,
      verify: chain,
    },
    null,
    2,
  )}\n`,
);
state.agent2Did = agent2Did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
