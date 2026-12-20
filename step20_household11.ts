/**
 * Step 20 — household 11: SAM'S CAMPUS POT — one org-owned agent ("Kavach Guard — Sam")
 * drawing on a $600/month campus pot in USD, 60 s hold TTL, and the FIRST live
 * `set-policy` LOOSENING (auto ≤ $10 → ≤ $40, no reset) right after a tightening —
 * the same $18 charge that HOLDs under the tight band auto-approves under the loose band.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step20_household11.ts
 *
 * The first USD household (earlier policies were GBP, INR and EUR): the same contract 1315
 * checks `currency` against the policy, so a GBP request against a USD pot is a live
 * `currency_mismatch` block. Creates one more org-owned agent DID under Kavach Labs (its own
 * API key, stored in ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,500 credits
 * from the tenant balance, frees a delegatee slot on the tenant's member-delegation document
 * (full at 10 after step 19) by retiring household 4's agent (Kavach Guard — Priya; its 11 live
 * receipts stay pinned — every reason code it proved is re-proved by later households), grants
 * the new agent `pausevault::check-payment` v0.1.1 only, installs the USD campus policy
 * (`contract/examples/policy_campus_usd.json`: auto ≤ $25, hold ≤ $250, $600 monthly pot,
 * 5 payments/day, six-merchant allowlist, casino / crypto-exchange / gift-cards / betting
 * blocked, 60 s hold TTL) and runs nineteen live checks against the vault:
 *   sam s-1 canteen food 1200 ($12)                 ALLOW auto_approve
 *   sam s-2 university tuition 24000 ($240)         HOLD  guardian_approval_required (hold, 60 s TTL)
 *   sam s-2 guardian_approved=true                  HOLD  approval_requires_owner (agent cannot self-approve)
 *   sam s-2 amount 25000                            BLOCK hold_mismatch
 *   sam s-3 casino food 3000                        BLOCK merchant_blocked (casino)
 *   sam s-4 stubhub transport 4000                  BLOCK merchant_not_allowed
 *   sam s-5 bookstore electronics 4000              BLOCK category_not_allowed
 *   sam s-6 hostel housing 30000 ($300)             BLOCK amount_above_hold_limit
 *   sam s-7 metro transport 8000 GBP                BLOCK currency_mismatch (USD pot, GBP request)
 *   owner   approve s-2 after the 60 s TTL          HOLD  guardian_approval_required, hold_expired
 *   owner   approve s-2 university tuition 24000    ALLOW guardian_approved
 *   sam s-2 replay after approval                   BLOCK duplicate_payment
 *   sam (no payment_id) hostel housing 20000        HOLD → MINTED hold-1
 *   owner   approve hold-1 hostel housing 20000     ALLOW guardian_approved
 *   owner   set-policy TIGHT (auto ≤ $10, no forget)  {policy_set:true}
 *   sam s-8 canteen food 1800 (was ALLOW at $18)   HOLD  guardian_approval_required (tightening is immediate)
 *   owner   set-policy LOOSE (auto ≤ $40, no forget)  {policy_set:true}  ← FIRST live loosening
 *   sam s-9 canteen food 1800 (was HOLD at $18)    ALLOW auto_approve (loosening is immediate too)
 *   sam s-10 pharmacy food 1500                     ALLOW auto_approve (day cap now full, 5)
 *   sam s-11 canteen food 900 ($9, under the auto)  BLOCK daily_limit_reached
 *   sam s-12 university tuition 24000               BLOCK monthly_limit_exceeded ($600 pot)
 *
 * Writes: proof/step20_household11_run.log, proof/step20_household11_state.json
 * Idempotent: existing T3N_AGENT13_DID is reused; funding is recorded in .step20_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step20_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT13_NAME = "Kavach Guard — Sam";
const AGENT_CREDITS = 5500;
const POLICY_FILE = `${REPO}/contract/examples/policy_campus_usd.json`;
const TIGHT_FILE = `${REPO}/contract/examples/policy_campus_usd_tight.json`;
const LOOSE_FILE = `${REPO}/contract/examples/policy_campus_usd_loose.json`;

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
out("== Step 20 — household 11: Sam's campus pot, one agent (Kavach Guard — Sam), USD policy + first live set-policy loosening ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 11.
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

const sam = await ensureAgent("T3N_AGENT13_DID", "T3N_AGENT13_API_KEY", "T3N_AGENT13_KEY_ID", AGENT13_NAME);
if (!sam.apiKey) throw new Error("missing sam API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_sam) {
  const seq: any = await t3n.fundAgent(sam.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 11 (Sam, USD campus pot) agent credit — 16 delegated checks",
  });
  state.funded_sam = true;
  state.funding_seq_sam = seq?.seqNo ?? seq;
  state.credits_sam = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to sam ${sam.did} (seq ${state.funding_seq_sam})`);
} else {
  out(`already funded ${state.credits_sam} credits to sam (seq ${state.funding_seq_sam})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the Sam agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents
// 1, 4–12). Free ONE slot by retiring household 4's agent (Kavach Guard — Priya,
// T3N_AGENT4_DID): its 11 live receipts (step 13) stay pinned in the proof pack, and every
// reason code it proved is re-proved by later households. Then grant the new agent
// check-payment.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(sam.did)) {
    out(`grant already present: Sam → check-payment v${version}`);
    return;
  }
  const priyaDid = rt.T3N_AGENT4_DID;
  if (!priyaDid) throw new Error("missing T3N_AGENT4_DID in runtime env (expected household 4's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== priyaDid);
  if (grants.length === before) throw new Error("expected to retire household 4 (Priya) to free a delegatee slot");
  out(`retired ${before - grants.length} household-4 (Priya) grant row(s) to free a delegatee slot (cap: 10)`);
  grants.push({ grantee: sam.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Sam → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the USD campus policy).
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
out("== reset vault (owner forget + set-policy policy_campus_usd.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
const tightPolicy = JSON.parse(fs.readFileSync(TIGHT_FILE, "utf8"));
const loosePolicy = JSON.parse(fs.readFileSync(LOOSE_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Nineteen evaluated checks as Sam / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(apiKey: string, label: string, input: unknown): Promise<any> {
  const res = await withRetry(`sam check-payment`, async () => {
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
  out(`sam ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 11 (Sam, $600 campus pot, USD, 60 s hold TTL) ==");
try {
  expect(
    "sam s-1 canteen food 1200 ($12 auto)",
    await agentCheck(sam.apiKey, "s-1 canteen food 1200 ($12 auto)", {
      amount_cents: 1200, currency: "USD", merchant: "canteen", category: "food", payment_id: "s-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  holdCreatedAt = Date.now();
  expect(
    "sam s-2 university tuition 24000 (hold, 60 s TTL)",
    await agentCheck(sam.apiKey, "s-2 university tuition 24000 (hold, 60 s TTL)", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "sam s-2 guardian_approved=true (agent)",
    await agentCheck(sam.apiKey, "s-2 guardian_approved=true (agent)", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "sam s-2 amount 25000 (hold mismatch)",
    await agentCheck(sam.apiKey, "s-2 amount 25000 (hold mismatch)", {
      amount_cents: 25000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2",
    }),
    "BLOCK",
    ["hold_mismatch"],
  );
  expect(
    "sam s-3 casino food 3000 (blocked casino)",
    await agentCheck(sam.apiKey, "s-3 casino food 3000 (blocked casino)", {
      amount_cents: 3000, currency: "USD", merchant: "casino", category: "food", payment_id: "s-3",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "sam s-4 stubhub transport 4000 (not on allowlist)",
    await agentCheck(sam.apiKey, "s-4 stubhub transport 4000 (not on allowlist)", {
      amount_cents: 4000, currency: "USD", merchant: "stubhub", category: "transport", payment_id: "s-4",
    }),
    "BLOCK",
    ["merchant_not_allowed"],
  );
  expect(
    "sam s-5 bookstore electronics 4000 (category not allowed)",
    await agentCheck(sam.apiKey, "s-5 bookstore electronics 4000 (category not allowed)", {
      amount_cents: 4000, currency: "USD", merchant: "bookstore", category: "electronics", payment_id: "s-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );
  expect(
    "sam s-6 hostel housing 30000 (above hold limit)",
    await agentCheck(sam.apiKey, "s-6 hostel housing 30000 (above hold limit)", {
      amount_cents: 30000, currency: "USD", merchant: "hostel", category: "housing", payment_id: "s-6",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "sam s-7 metro transport 8000 GBP (currency mismatch on a USD pot)",
    await agentCheck(sam.apiKey, "s-7 metro transport 8000 GBP (currency mismatch)", {
      amount_cents: 8000, currency: "GBP", merchant: "metro", category: "transport", payment_id: "s-7",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );

  // Wait for the 60 s hold TTL on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the s-2 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "owner approve s-2 after TTL (expired hold cannot be approved)",
    await ownerApprove("owner approve s-2 after TTL (expired hold)", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve s-2 university tuition 24000",
    await ownerApprove("owner approve s-2 university tuition 24000", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "sam s-2 replay after approval (duplicate)",
    await agentCheck(sam.apiKey, "s-2 replay after approval (duplicate)", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck(sam.apiKey, "hostel housing 20000 (no payment_id -> minted hold)", {
    amount_cents: 20000, currency: "USD", merchant: "hostel", category: "housing",
  });
  expect("sam minted hold hostel housing 20000", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);

  expect(
    "owner approve hold-1 hostel housing 20000",
    await ownerApprove("owner approve hold-1 hostel housing 20000", {
      amount_cents: 20000, currency: "USD", merchant: "hostel", category: "housing", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // FIRST LIVE MID-RUN POLICY JSON TWEAK, THEN THE FIRST LIVE LOOSENING:
  // the owner tightens the auto-approve band from $25 to $10 with set-policy — no forget, so the
  // ledger and the receipt chain must survive untouched. Then (the first live loosening!) the
  // owner raises the band to $40 with another set-policy: a $18 charge that HOLDs in the tight
  // band auto-approves in the loose band, again with no reset.
  out("");
  out("== owner set-policy TIGHT (auto_approve_cents 2500 → 1000; no reset) ==");
  const setTight = await ownerCall("set-policy tight", "set-policy", tightPolicy);
  out(`set-policy (tight): ${JSON.stringify(setTight)}`);
  if (setTight?.policy_set !== true) failures.push(`set-policy tight: expected policy_set true, got ${JSON.stringify(setTight)}`);

  expect(
    "sam s-8 canteen food 1800 (was ALLOW at $12, now HOLD after tightening)",
    await agentCheck(sam.apiKey, "s-8 canteen food 1800 (after tightening: HOLD)", {
      amount_cents: 1800, currency: "USD", merchant: "canteen", category: "food", payment_id: "s-8",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );

  out("");
  out("== owner set-policy LOOSE (auto_approve_cents 1000 → 4000; no reset) — FIRST LIVE LOOSENING ==");
  const setLoose = await ownerCall("set-policy loose", "set-policy", loosePolicy);
  out(`set-policy (loose): ${JSON.stringify(setLoose)}`);
  if (setLoose?.policy_set !== true) failures.push(`set-policy loose: expected policy_set true, got ${JSON.stringify(setLoose)}`);

  expect(
    "sam s-9 canteen food 1800 (HOLD at $18 under tight band, now ALLOW after loosening)",
    await agentCheck(sam.apiKey, "s-9 canteen food 1800 (after loosening: ALLOW)", {
      amount_cents: 1800, currency: "USD", merchant: "canteen", category: "food", payment_id: "s-9",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "sam s-10 pharmacy food 1500 ($15, fifth payment fills the day cap)",
    await agentCheck(sam.apiKey, "s-10 pharmacy food 1500 ($15 auto, day cap fills)", {
      amount_cents: 1500, currency: "USD", merchant: "pharmacy", category: "food", payment_id: "s-10",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "sam s-11 canteen food 900 ($9 under the loose auto, daily cap full)",
    await agentCheck(sam.apiKey, "s-11 canteen food 900 (daily limit reached)", {
      amount_cents: 900, currency: "USD", merchant: "canteen", category: "food", payment_id: "s-11",
    }),
    "BLOCK",
    ["daily_limit_reached"],
  );
  expect(
    "sam s-12 university tuition 24000 (monthly limit exceeded)",
    await agentCheck(sam.apiKey, "s-12 university tuition 24000 (monthly limit exceeded)", {
      amount_cents: 24000, currency: "USD", merchant: "university", category: "tuition", payment_id: "s-12",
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
if (receipts.length !== 19) failures.push(`expected 19 receipts, got ${receipts.length}`);
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 19) failures.push(`status chain.seq: expected 19, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 48500) failures.push(`status spent_cents: expected 48500, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 5) failures.push(`status day_txn_count: expected 5, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 11500) failures.push(`status monthly_remaining_cents: expected 11500, got ${st.monthly_remaining_cents}`);
if (st && st.policy?.currency !== "USD") failures.push(`status policy.currency: expected USD, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 4000) failures.push(`status policy.auto_approve_cents: expected 4000 (loosened), got ${st.policy?.auto_approve_cents}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD11: ALL OK" : `HOUSEHOLD11 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step20_household11_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step20_household11_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent13Did: sam.did,
      agent13Name: AGENT13_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      tight_policy: tightPolicy,
      loose_policy: loosePolicy,
      funding: {
        sam: {
          credits: state.credits_sam,
          seq: state.funding_seq_sam,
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
state.agent13Did = sam.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
