/**
 * Step 13 — fourth household member DID (org-owned agent "Kavach Guard — Priya", a university
 * student budget with a short 60 s hold TTL).
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step13_household4.ts
 *
 * Creates a fourth org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 3,500 credits from the tenant
 * balance, grants it `pausevault::check-payment` v0.1.1 only, installs the student-budget policy
 * (`contract/examples/policy_student.json`: auto ≤ £10, hold to £40, £120 monthly cap, 3 txns/day,
 * hold TTL 60 s) and runs eleven delegated checks against the live vault:
 *   ALLOW (auto), ALLOW (auto), HOLD, BLOCK hold_mismatch, HOLD approval_requires_owner,
 *   BLOCK merchant_not_allowed, BLOCK currency_mismatch, BLOCK merchant_blocked,
 *   then after the 60 s TTL elapses the same pending payment renews with HOLD hold_expired,
 *   ALLOW (auto, 3rd txn today), BLOCK daily_limit_reached.
 *
 * Writes: proof/step13_household4_run.log, proof/step13_household4_state.json
 * Idempotent: an existing T3N_AGENT4_DID is reused; funding is recorded in .step13_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step13_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT4_NAME = "Kavach Guard — Priya";
const AGENT4_CREDITS = 3500;
const POLICY_FILE = `${REPO}/contract/examples/policy_student.json`;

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
out("== Step 13 — household 4 agent DID (Kavach Guard — Priya, student budget, 60 s hold TTL) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the fourth org-owned agent.
let agent4Did = rt.T3N_AGENT4_DID;
if (!agent4Did) {
  const created: any = await t3n.createAgent(orgDid, AGENT4_NAME);
  agent4Did = created.agentDid?.value ?? String(created.agentDid);
  rt.T3N_AGENT4_DID = agent4Did;
  rt.T3N_AGENT4_API_KEY = created.apiKey;
  rt.T3N_AGENT4_KEY_ID = created.keyId;
  writeRT(rt);
  out(`created agent: ${agent4Did} (${AGENT4_NAME}), keyId ${created.keyId}`);
} else {
  out(`reusing agent: ${agent4Did}`);
}
const agent4Key = rt.T3N_AGENT4_API_KEY;
if (!agent4Key) throw new Error("missing T3N_AGENT4_API_KEY");

// 2. Fund once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded) {
  const seq: any = await t3n.fundAgent(agent4Did, toBaseUnits(AGENT4_CREDITS), {
    note: "Kavach household 4 (Priya, student budget) agent credit",
  });
  state.funded = true;
  state.fundingSeq = seq?.seqNo ?? seq;
  state.credits = AGENT4_CREDITS;
  out(`funded ${AGENT4_CREDITS} credits (seq ${state.fundingSeq})`);
} else {
  out(`already funded ${state.credits} credits (seq ${state.fundingSeq})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: agent4 may call pausevault::check-payment v0.1.1 only.
const doc: any = await t3n.getMemberDelegation();
const has = (doc.grants ?? []).some(
  (g: any) => g.grantee === agent4Did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
);
if (!has) {
  await t3n.memberDelegationUpdate({
    grants: [
      ...(doc.grants ?? []),
      { grantee: agent4Did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version },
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

// 4. Reset the vault (owner forget + set-policy with the student-budget policy).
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
out("== reset vault (owner forget + set-policy policy_student.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Eleven delegated checks as agent4 (receipts continue the tenant's vault chain).
//    The hold TTL is 60 s, so the run pauses ~70 s between check 3 and check 9 so the pending
//    hold genuinely expires on the cluster clock (reason `hold_expired`).

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agent4Check(label: string, input: unknown): Promise<any> {
  const res = await withRetry("agent4 check-payment", async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: agent4Key,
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
out("== checks as household 4 (Kavach Guard — Priya, student budget) ==");
try {
  expect(
    "h4-1 tfl transport 450",
    await agent4Check("h4-1 tfl transport 450", {
      amount_cents: 450, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "h4-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h4-2 tesco groceries 900",
    await agent4Check("h4-2 tesco groceries 900", {
      amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "h4-2",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h4-3 campus-bookshop education 2500 (hold, 60 s TTL)",
    await agent4Check("h4-3 campus-bookshop education 2500 (hold)", {
      amount_cents: 2500, currency: "GBP", merchant: "campus-bookshop", category: "education", payment_id: "h4-3",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  holdCreatedAt = Date.now();
  expect(
    "h4-3 replay with different amount 2400 (hold mismatch)",
    await agent4Check("h4-3 amount 2400 (hold mismatch)", {
      amount_cents: 2400, currency: "GBP", merchant: "campus-bookshop", category: "education", payment_id: "h4-3",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "h4-3 replay with guardian_approved=true (agent self-approve)",
    await agent4Check("h4-3 guardian_approved=true (agent)", {
      amount_cents: 2500, currency: "GBP", merchant: "campus-bookshop", category: "education", payment_id: "h4-3", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "h4-4 amazon groceries 500 (merchant not on allowlist)",
    await agent4Check("h4-4 amazon groceries 500 (not allowed)", {
      amount_cents: 500, currency: "GBP", merchant: "amazon", category: "groceries", payment_id: "h4-4",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "h4-5 tesco groceries 500 EUR (currency mismatch)",
    await agent4Check("h4-5 tesco groceries 500 EUR (currency mismatch)", {
      amount_cents: 500, currency: "EUR", merchant: "tesco", category: "groceries", payment_id: "h4-5",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "h4-6 crypto-exchange education 500 (blocked merchant)",
    await agent4Check("h4-6 crypto-exchange education 500 (blocked)", {
      amount_cents: 500, currency: "GBP", merchant: "crypto-exchange", category: "education", payment_id: "h4-6",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );

  // Wait for the 60 s hold TTL to elapse on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the h4-3 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "h4-3 replay after TTL (hold expired, renewed)",
    await agent4Check("h4-3 replay after TTL (hold expired)", {
      amount_cents: 2500, currency: "GBP", merchant: "campus-bookshop", category: "education", payment_id: "h4-3",
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "h4-7 sainsburys groceries 800 (3rd txn today)",
    await agent4Check("h4-7 sainsburys groceries 800", {
      amount_cents: 800, currency: "GBP", merchant: "sainsburys", category: "groceries", payment_id: "h4-7",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "h4-8 tfl transport 400 (daily limit reached)",
    await agent4Check("h4-8 tfl transport 400 (daily limit)", {
      amount_cents: 400, currency: "GBP", merchant: "tfl", category: "transport", payment_id: "h4-8",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
} catch (e: any) {
  failures.push(`agent4 call failed: ${String(e?.message ?? e).slice(0, 200)} ${e?.status ?? ""}`);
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
if (receipts.length !== 11) failures.push(`expected 11 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 11) failures.push(`status chain.seq: expected 11, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD4: ALL OK" : `HOUSEHOLD4 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step13_household4_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step13_household4_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent4Did,
      agent4Name: AGENT4_NAME,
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
state.agent4Did = agent4Did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
