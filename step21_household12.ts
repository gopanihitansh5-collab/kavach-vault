/**
 * Step 21 — household 12: ANYA'S SHARE-HOUSE POT — the FIRST AUD policy, the FIRST policy with
 * NO merchant allowlist (open payee list: only the blocked list applies), and the FIRST live
 * boundary proofs at every amount line of the contract:
 *   - amount == auto_approve_cents           → ALLOW  (A$20.00 exactly)
 *   - amount == auto_approve_cents + 1       → HOLD   (A$20.01)
 *   - amount == hold_limit_cents             → HOLD   (A$200.00 exactly)
 *   - amount == hold_limit_cents + 1         → BLOCK  amount_above_hold_limit (A$200.01)
 *   - spent + amount == monthly_limit_cents  → ALLOW  (A$480 + A$20 == A$500 exactly)
 *   - spent + amount >  monthly_limit_cents  → BLOCK  monthly_limit_exceeded (1 more attempt)
 * plus the FIRST live proof that an owner `guardian_approved` request for an UNKNOWN payment
 * creates a HOLD instead of executing (the owner cannot one-shot approve: approval resolves an
 * existing hold only), a 60 s hold TTL (expired-hold owner approval refused + renewal), a minted
 * hold id hold-1, hold_mismatch, currency_mismatch (GBP request against the AUD pot),
 * duplicate_payment, merchant_blocked and category_not_allowed.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx step21_household12.ts
 *
 * Creates one more org-owned agent DID under Kavach Labs (its own API key, stored in
 * ~/.hermes/secrets/t3n_runtime.env, never printed), funds it 5,000 credits from the tenant
 * balance, frees a delegatee slot on the tenant's member-delegation document (full at 10 after
 * step 20) by retiring household 5's agent (Kavach Guard — Grandad; its 12 live receipts stay
 * pinned — every reason code it proved is re-proved by later households), grants the new agent
 * `pausevault::check-payment` v0.1.1 only, installs the AUD share-house policy
 * (`contract/examples/policy_sharehouse_aud.json`: currency AUD, auto ≤ A$20, hold ≤ A$200,
 * A$500 monthly pot, 10 payments/day, categories rent/groceries/transport/utilities/food,
 * blocked casino / crypto-exchange / gift-cards, NO allowed_merchants list, 60 s hold TTL) and
 * runs twenty-two live checks against the vault:
 *   anya a-1 woolworths groceries 2000 (== auto line)        ALLOW auto_approve
 *   anya a-2 woolworths groceries 2001 (auto + 1)            HOLD  guardian_approval_required
 *   anya a-2 guardian_approved=true (agent)                  HOLD  approval_requires_owner
 *   owner approve a-2 woolworths groceries 2001               ALLOW guardian_approved
 *   anya a-3 opal-card transport 1500 (never-listed merchant) ALLOW auto_approve (no allowlist)
 *   anya a-4 casino groceries 3000                            BLOCK merchant_blocked
 *   anya a-5 woolworths crypto 3000                           BLOCK category_not_allowed
 *   anya a-6 woolworths rent 20000 (== hold line)            HOLD  guardian_approval_required
 *   anya a-7 woolworths rent 20001 (hold line + 1)           BLOCK amount_above_hold_limit
 *   anya a-8 woolworths rent 5000 GBP                         BLOCK currency_mismatch
 *   owner approve a-6 amount 19999                            BLOCK hold_mismatch
 *   owner approve a-6 after the 60 s TTL                      HOLD  guardian_approval_required, hold_expired
 *   owner approve a-6 woolworths rent 20000                   ALLOW guardian_approved
 *   anya a-6 replay after approval                            BLOCK duplicate_payment
 *   owner a-9 pre-approve with NO pending hold (unknown)      HOLD  guardian_approval_required (hold created, not executed)
 *   owner approve a-9 woolworths groceries 8000               ALLOW guardian_approved
 *   anya (no payment_id) woolworths groceries 5000            HOLD → MINTED hold-1
 *   owner approve hold-1 woolworths groceries 5000            ALLOW guardian_approved
 *   anya a-12 woolworths rent 9499                            HOLD  guardian_approval_required
 *   owner approve a-12 woolworths rent 9499                   ALLOW guardian_approved
 *   anya a-14 woolworths groceries 2000 (48000+2000==50000)   ALLOW auto_approve (exact monthly cap)
 *   anya a-15 woolworths groceries 100                         BLOCK monthly_limit_exceeded
 *
 * Writes: proof/step21_household12_run.log, proof/step21_household12_state.json
 * Idempotent: existing T3N_AGENT14_DID is reused; funding is recorded in .step21_state.json.
 */

import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step21_state.json";
const REPO = "/home/ubuntu/hermes-work/t3-vault";
const AGENT14_NAME = "Kavach Guard — Anya";
const AGENT_CREDITS = 5000;
const POLICY_FILE = `${REPO}/contract/examples/policy_sharehouse_aud.json`;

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
out("== Step 21 — household 12: Anya's share-house pot, one agent (Kavach Guard — Anya), first AUD policy, first no-allowlist policy, first live boundary proofs ==");
out(`time: ${new Date().toISOString()}  contract: ${contractName} v${version}`);

const state: any = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};

// 1. Create (or reuse) the org-owned agent for household 12.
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

const anya = await ensureAgent("T3N_AGENT14_DID", "T3N_AGENT14_API_KEY", "T3N_AGENT14_KEY_ID", AGENT14_NAME);
if (!anya.apiKey) throw new Error("missing anya API key in runtime env");

// 2. Fund the agent once from the tenant balance.
const beforeBalance: any = await t3n.getBalance();
out(`tenant balance before: ${formatTokens(beforeBalance.available)}`);
if (!state.funded_anya) {
  const seq: any = await t3n.fundAgent(anya.did, toBaseUnits(AGENT_CREDITS), {
    note: "Kavach household 12 (Anya, AUD share-house pot) agent credit — 14 delegated checks",
  });
  state.funded_anya = true;
  state.funding_seq_anya = seq?.seqNo ?? seq;
  state.credits_anya = AGENT_CREDITS;
  fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  out(`funded ${AGENT_CREDITS} credits to anya ${anya.did} (seq ${state.funding_seq_anya})`);
} else {
  out(`already funded ${state.credits_anya} credits to anya (seq ${state.funding_seq_anya})`);
}
const afterFund: any = await t3n.getBalance();
out(`tenant balance after funding: ${formatTokens(afterFund.available)}`);

// 3. Delegation: the Anya agent may call pausevault::check-payment v0.1.1 only.
//
// The member-delegation document accepts at most 10 unique delegatees and is full (agents
// 1, 5–13). Free ONE slot by retiring household 5's agent (Kavach Guard — Grandad,
// T3N_AGENT5_DID): its 12 live receipts (step 14) stay pinned in the proof pack, and every
// reason code it proved is re-proved by later households. Then grant the new agent
// check-payment.
async function ensureGrants(): Promise<void> {
  const doc: any = await t3n.getMemberDelegation();
  let grants: any[] = doc.grants ?? [];
  const has = (did: string) =>
    grants.some(
      (g: any) => g.grantee === did && g.contract_id === contractName && g.function === "check-payment" && g.version_req === version,
    );
  if (has(anya.did)) {
    out(`grant already present: Anya → check-payment v${version}`);
    return;
  }
  const grandadDid = rt.T3N_AGENT5_DID;
  if (!grandadDid) throw new Error("missing T3N_AGENT5_DID in runtime env (expected household 5's agent)");
  const before = grants.length;
  grants = grants.filter((g: any) => g.grantee !== grandadDid);
  if (grants.length === before) throw new Error("expected to retire household 5 (Grandad) to free a delegatee slot");
  out(`retired ${before - grants.length} household-5 (Grandad) grant row(s) to free a delegatee slot (cap: 10)`);
  grants.push({ grantee: anya.did, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version });
  out(`granted: Anya → check-payment v${version} on pausevault`);
  await t3n.memberDelegationUpdate({ grants, discover_dids: doc.discover_dids ?? [] });
}
await ensureGrants();
const after: any = await t3n.getMemberDelegation();
const rows = (after.grants ?? []).map(
  (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
);
out(`delegation grants (${rows.length}): ${rows.join(" | ")}`);

// 4. Reset the vault (owner forget + set-policy with the AUD share-house policy).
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
out("== reset vault (owner forget + set-policy policy_sharehouse_aud.json) ==");
const policy = JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
out(`policy: ${JSON.stringify(policy)}`);
const forgot = await ownerCall("forget reset", "forget", {});
out(`forget: ${JSON.stringify(forgot)}`);
const setp = await ownerCall("set-policy", "set-policy", policy);
out(`set-policy: ${JSON.stringify(setp)}`);

// 5. Twenty-two evaluated checks as Anya / the owner.

const receipts: Receipt[] = [];
const failures: string[] = [];
let holdCreatedAt = 0;

async function agentCheck(label: string, input: unknown): Promise<any> {
  const res = await withRetry(`anya check-payment`, async () => {
    const r = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: anya.apiKey,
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
  out(`anya ${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}`);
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
out("== checks as household 12 (Anya, A$500 share-house pot, AUD, open payee list, 60 s hold TTL) ==");
try {
  expect(
    "anya a-1 woolworths groceries 2000 (== the A$20.00 auto line)",
    await agentCheck("a-1 woolworths groceries 2000 (== auto line: ALLOW)", {
      amount_cents: 2000, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  expect(
    "anya a-2 woolworths groceries 2001 (auto line + 1 cent)",
    await agentCheck("a-2 woolworths groceries 2001 (auto + 1: HOLD)", {
      amount_cents: 2001, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "anya a-2 guardian_approved=true (agent)",
    await agentCheck("a-2 guardian_approved=true (agent cannot self-approve)", {
      amount_cents: 2001, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );
  expect(
    "owner approve a-2 woolworths groceries 2001",
    await ownerApprove("owner approve a-2 woolworths groceries 2001", {
      amount_cents: 2001, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-2", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  expect(
    "anya a-3 opal-card transport 1500 (never-listed merchant: open payee list)",
    await agentCheck("a-3 opal-card transport 1500 (never-listed merchant accepted: no allowlist)", {
      amount_cents: 1500, currency: "AUD", merchant: "opal-card", category: "transport", payment_id: "a-3",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "anya a-4 casino groceries 3000 (blocked merchant, no allowlist)",
    await agentCheck("a-4 casino groceries 3000 (blocked merchant still enforced)", {
      amount_cents: 3000, currency: "AUD", merchant: "casino", category: "groceries", payment_id: "a-4",
    }),
    "BLOCK",
    ["merchant_blocked"],
  );
  expect(
    "anya a-5 woolworths crypto 3000 (category not allowed)",
    await agentCheck("a-5 woolworths crypto 3000 (category not allowed)", {
      amount_cents: 3000, currency: "AUD", merchant: "woolworths", category: "crypto", payment_id: "a-5",
    }),
    "BLOCK",
    ["category_not_allowed"],
  );

  holdCreatedAt = Date.now();
  expect(
    "anya a-6 woolworths rent 20000 (== the A$200.00 hold line)",
    await agentCheck("a-6 woolworths rent 20000 (== hold line: HOLD, 60 s TTL)", {
      amount_cents: 20000, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-6",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "anya a-7 woolworths rent 20001 (hold line + 1 cent)",
    await agentCheck("a-7 woolworths rent 20001 (hold line + 1: BLOCK)", {
      amount_cents: 20001, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-7",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );
  expect(
    "anya a-8 woolworths rent 5000 GBP (currency mismatch on an AUD pot)",
    await agentCheck("a-8 woolworths rent 5000 GBP (currency mismatch)", {
      amount_cents: 5000, currency: "GBP", merchant: "woolworths", category: "rent", payment_id: "a-8",
    }),
    "BLOCK",
    ["currency_mismatch"],
  );
  expect(
    "owner approve a-6 amount 19999 (hold mismatch)",
    await ownerApprove("owner approve a-6 amount 19999 (hold mismatch)", {
      amount_cents: 19999, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-6", guardian_approved: true,
    }),
    "BLOCK",
    ["hold_mismatch"],
  );

  // Wait for the 60 s hold TTL on the cluster clock (>= 68 s since hold creation).
  const elapsed = Date.now() - holdCreatedAt;
  const waitMs = 68_000 - elapsed;
  if (waitMs > 0) {
    out("");
    out(`waiting ${Math.ceil(waitMs / 1000)}s for the a-6 hold TTL (60 s) to expire…`);
    await sleep(waitMs);
  }
  expect(
    "owner approve a-6 after TTL (expired hold cannot be approved)",
    await ownerApprove("owner approve a-6 after TTL (expired hold)", {
      amount_cents: 20000, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-6", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "hold_expired"],
  );
  expect(
    "owner approve a-6 woolworths rent 20000",
    await ownerApprove("owner approve a-6 woolworths rent 20000", {
      amount_cents: 20000, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-6", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );
  expect(
    "anya a-6 replay after approval (duplicate)",
    await agentCheck("a-6 replay after approval (duplicate)", {
      amount_cents: 20000, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-6",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  // FIRST live proof: an owner `guardian_approved` request for an UNKNOWN payment (no hold exists)
  // creates the hold instead of executing — the owner cannot one-shot approve; approval resolves
  // an existing hold only.
  const preApprove = await ownerApprove("owner a-9 pre-approve with NO pending hold (unknown payment)", {
    amount_cents: 8000, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-9", guardian_approved: true,
  });
  expect("owner a-9 pre-approve without a pending hold", preApprove, "HOLD", ["guardian_approval_required"]);
  expect(
    "owner approve a-9 woolworths groceries 8000",
    await ownerApprove("owner approve a-9 woolworths groceries 8000", {
      amount_cents: 8000, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-9", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Minted hold id: no payment_id in the request, so the contract mints hold-1 and returns it.
  const minted = await agentCheck("woolworths groceries 5000 (no payment_id -> minted hold)", {
    amount_cents: 5000, currency: "AUD", merchant: "woolworths", category: "groceries",
  });
  expect("anya minted hold woolworths groceries 5000", minted, "HOLD", ["guardian_approval_required"]);
  if (minted?.payment_id !== "hold-1") failures.push(`minted hold id: expected hold-1, got ${minted?.payment_id}`);
  if (minted?.receipt?.payment_id !== "hold-1") failures.push(`minted hold receipt payment_id: expected hold-1, got ${minted?.receipt?.payment_id}`);
  expect(
    "owner approve hold-1 woolworths groceries 5000",
    await ownerApprove("owner approve hold-1 woolworths groceries 5000", {
      amount_cents: 5000, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "hold-1", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  expect(
    "anya a-12 woolworths rent 9499 (HOLD; brings spent to 48000)",
    await agentCheck("a-12 woolworths rent 9499 (HOLD; brings spent to 48000)", {
      amount_cents: 9499, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-12",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expect(
    "owner approve a-12 woolworths rent 9499",
    await ownerApprove("owner approve a-12 woolworths rent 9499", {
      amount_cents: 9499, currency: "AUD", merchant: "woolworths", category: "rent", payment_id: "a-12", guardian_approved: true,
    }),
    "ALLOW",
    ["guardian_approved"],
  );

  // Exact monthly cap boundary: spent 48,000 + 2,000 == 50,000 == monthly_limit_cents → ALLOW.
  expect(
    "anya a-14 woolworths groceries 2000 (48000 + 2000 == the A$500 monthly cap exactly)",
    await agentCheck("a-14 woolworths groceries 2000 (== exact monthly cap: ALLOW)", {
      amount_cents: 2000, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-14",
    }),
    "ALLOW",
    ["auto_approve"],
  );
  expect(
    "anya a-15 woolworths groceries 100 (1 cent over the monthly cap: BLOCK)",
    await agentCheck("a-15 woolworths groceries 100 (over the monthly cap: BLOCK)", {
      amount_cents: 100, currency: "AUD", merchant: "woolworths", category: "groceries", payment_id: "a-15",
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
if (receipts.length !== 22) failures.push(`expected 22 receipts, got ${receipts.length}`);
const tally = { ALLOW: 0, HOLD: 0, BLOCK: 0 } as Record<string, number>;
for (const r of receipts) tally[r.verdict] = (tally[r.verdict] ?? 0) + 1;
out(`verdict tally: ALLOW ${tally.ALLOW} / HOLD ${tally.HOLD} / BLOCK ${tally.BLOCK}`);
if (tally.ALLOW !== 8 || tally.HOLD !== 7 || tally.BLOCK !== 7) {
  failures.push(`verdict tally: expected 8/7/7, got ${tally.ALLOW}/${tally.HOLD}/${tally.BLOCK}`);
}
const localHead = receipts.length > 0 ? receipts[receipts.length - 1].head : "none";
if (st && st.chain?.seq !== 22) failures.push(`status chain.seq: expected 22, got ${st.chain?.seq}`);
if (st && st.chain?.head !== localHead) failures.push(`status chain.head ${st?.chain?.head} != local head ${localHead}`);
if (st && st.spent_cents !== 50000) failures.push(`status spent_cents: expected 50000, got ${st.spent_cents}`);
if (st && st.day_txn_count !== 8) failures.push(`status day_txn_count: expected 8, got ${st.day_txn_count}`);
if (st && st.monthly_remaining_cents !== 0) failures.push(`status monthly_remaining_cents: expected 0, got ${st.monthly_remaining_cents}`);
if (st && st.policy?.currency !== "AUD") failures.push(`status policy.currency: expected AUD, got ${st.policy?.currency}`);
if (st && st.policy?.auto_approve_cents !== 2000) failures.push(`status policy.auto_approve_cents: expected 2000, got ${st.policy?.auto_approve_cents}`);
if (st && st.policy?.allowed_merchants !== undefined) failures.push(`status policy.allowed_merchants: expected absent (open payee list), got ${JSON.stringify(st.policy?.allowed_merchants)}`);
out(`local head: ${localHead}`);

try {
  const bal: any = await t3n.getBalance();
  out(`tenant balance available: ${formatTokens(bal.available)}`);
} catch {}

out(failures.length === 0 ? "HOUSEHOLD12: ALL OK" : `HOUSEHOLD12 FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(`${REPO}/proof/step21_household12_run.log`, `${lines.join("\n")}\n`);
fs.writeFileSync(
  `${REPO}/proof/step21_household12_state.json`,
  `${JSON.stringify(
    {
      at: new Date().toISOString(),
      agent14Did: anya.did,
      agent14Name: AGENT14_NAME,
      org: orgDid,
      contract: contractName,
      version,
      policy,
      funding: {
        anya: {
          credits: state.credits_anya,
          seq: state.funding_seq_anya,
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
state.agent14Did = anya.did;
state.runAt = new Date().toISOString();
fs.writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
if (failures.length > 0) process.exit(1);
