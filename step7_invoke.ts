import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, formatTokens } from "@terminal3/t3n-sdk";
import { verifyChain, type Receipt } from "./receipts.ts";

const STATE = "/home/ubuntu/hermes-work/t3-vault/.step7_state.json";
const state = JSON.parse(fs.readFileSync(STATE, "utf8"));
const contractName: string = state.contractName;
const version: string = state.version;

const rt: Record<string, string> = {};
for (const l of fs.readFileSync("/home/ubuntu/.hermes/secrets/t3n_runtime.env", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) rt[m[1]] = m[2];
}

const { t3n, tenantDid } = await getClient();
const agentDid = rt.T3N_AGENT_DID;
const agentApiKey = rt.T3N_AGENT_API_KEY;
if (!agentDid || !agentApiKey) throw new Error("missing agent DID or API key in runtime env");

const policy = JSON.parse(
  fs.readFileSync("/home/ubuntu/hermes-work/t3-vault/contract/examples/policy.json", "utf8"),
);

const failures: string[] = [];
const receipts: Receipt[] = [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PACE_MS = 4_000;
const RATE_WAIT_MS = 62_000;

/** The node meters compute fuel per minute per DID: pace every call and back off on 429. */
async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const rateLimited = e?.status === 429 || /rate limit|fuel_per_minute/i.test(msg);
      if (rateLimited && attempt < 3) {
        console.log(`  [${label}] rate-limited; waiting ${RATE_WAIT_MS / 1000}s (attempt ${attempt}/3)`);
        await sleep(RATE_WAIT_MS);
        continue;
      }
      throw e;
    }
  }
  throw new Error("unreachable");
}

async function ownerCall(label: string, function_name: string, input: unknown): Promise<any> {
  const res: any = await withRetry(label, async () => {
    const out = await t3n.executeAndDecode({
      contract_id: contractName,
      contract_version: version,
      function_name,
      input,
    } as any);
    await sleep(PACE_MS);
    return out;
  });
  return res;
}

async function ownerTry(label: string, function_name: string, input: unknown): Promise<any | undefined> {
  try {
    return await ownerCall(label, function_name, input);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    console.log(`${label}: ERROR ${msg.slice(0, 240)} status=${e?.status} reason=${e?.reason}`);
    failures.push(`${label}: owner call failed`);
    return undefined;
  }
}

function record(label: string, res: any) {
  if (res?.receipt) receipts.push(res.receipt as Receipt);
  const hold = res?.hold ? ` hold{amount:${res.hold.amount_cents},expires:${res.hold.expires_at}}` : "";
  console.log(`${label}: verdict=${res?.verdict} reasons=${JSON.stringify(res?.reasons)} payment_id=${res?.payment_id}${hold}`);
  if (res?.receipt) {
    console.log(
      `   receipt seq=${res.receipt.seq} prev=${String(res.receipt.prev_head).slice(0, 12)}… head=${String(res.receipt.head).slice(0, 12)}…`,
    );
  }
}

function expect(label: string, res: any, verdict: string, reasons?: string[]) {
  if (!res) {
    failures.push(`${label}: no response`);
    return;
  }
  if (res.verdict !== verdict) failures.push(`${label}: expected ${verdict}, got ${res.verdict} (${JSON.stringify(res.reasons)})`);
  if (reasons && JSON.stringify(res.reasons) !== JSON.stringify(reasons)) {
    failures.push(`${label}: expected reasons ${JSON.stringify(reasons)}, got ${JSON.stringify(res.reasons)}`);
  }
}

async function agentRaw(input: unknown, function_name = "check-payment"): Promise<any> {
  return withRetry(`agent ${function_name}`, async () => {
    const res = await invoke<any>({
      baseUrl: getNodeUrl(),
      apiKey: agentApiKey!,
      request: {
        contract_id: contractName,
        contract_version: version,
        function_name,
        pii_did: tenantDid,
        input,
      },
    });
    await sleep(PACE_MS);
    return res;
  });
}

async function agentCheck(label: string, input: unknown): Promise<any | undefined> {
  try {
    const res = await agentRaw(input);
    record(label, res);
    return res;
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    console.log(`${label}: ERROR ${msg.slice(0, 240)} status=${e?.status} reason=${e?.reason}`);
    failures.push(`${label}: agent call failed`);
    return undefined;
  }
}

async function expectAgentRefused(label: string, function_name: string, input: unknown) {
  try {
    const res = await agentRaw(input, function_name);
    console.log(`${label}: UNEXPECTED SUCCESS ${JSON.stringify(res).slice(0, 160)}`);
    failures.push(`${label}: expected a refusal but the call succeeded`);
  } catch (e: any) {
    console.log(`${label}: refused — status=${e?.status} ${String(e?.message ?? e).slice(0, 100)} reason=${e?.reason ?? ""}`);
  }
}

function printGrants(title: string, doc: any) {
  const rows = (doc.grants ?? []).map(
    (g: any) => `${String(g.grantee).slice(-8)} → ${String(g.contract_id).split(":").pop()} :: ${g.function} (v${g.version_req ?? "*"})`,
  );
  console.log(`${title} grants (${rows.length}): ${rows.join(" | ")}`);
}

// ---------------------------------------------------------------------------
// 0. Delegation already replaced in the first attempt; show it is check-payment only.
// ---------------------------------------------------------------------------
console.log(`== 0. delegation for ${contractName.split(":").pop()} (v${version}) ==`);
const before = await t3n.getMemberDelegation();
printGrants("current", before);
const mine = (before.grants as any[]).filter((g) => g.grantee === agentDid && g.contract_id === contractName);
if (mine.length !== 1 || mine[0].function !== "check-payment" || mine[0].version_req !== version) {
  console.log("replacing grant…");
  const kept = (before.grants as any[]).filter((g) => !(g.grantee === agentDid && g.contract_id === contractName));
  await t3n.memberDelegationUpdate({
    grants: [...kept, { grantee: agentDid, contract_id: contractName, function: "check-payment", scopes: [], allowed_hosts: [], version_req: version } as any],
    discover_dids: before.discover_dids ?? [],
  });
  printGrants("after  ", await t3n.getMemberDelegation());
}

// ---------------------------------------------------------------------------
// 1. Reset: forget everything from the rehearsal, then prove the vault is empty.
// ---------------------------------------------------------------------------
console.log("== 1. forget (reset rehearsal state) ==");
const forgot0 = await ownerTry("forget reset", "forget", {});
console.log("forget:", JSON.stringify(forgot0));
const stReset = await ownerTry("status reset", "status", {});
console.log("status:", JSON.stringify(stReset));
if (!stReset || stReset.has_policy !== false || stReset.spent_cents !== 0 || stReset.chain?.seq !== 0) {
  failures.push(`status after reset: expected an empty vault, got ${JSON.stringify(stReset)}`);
}

console.log("== 2. set-policy as owner (guardian) ==");
const setp = await ownerTry("set-policy", "set-policy", policy);
console.log("set-policy:", JSON.stringify(setp));
if (!setp || setp.policy_set !== true) failures.push("set-policy did not return policy_set=true");

// ---------------------------------------------------------------------------
// 3. Auto-approve band
// ---------------------------------------------------------------------------
console.log("== 3. agent: tesco / groceries / 1250 (auto-approve band) ==");
expect(
  "p-1",
  await agentCheck("p-1 tesco groceries 1250", {
    amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1",
  }),
  "ALLOW",
  ["auto_approve"],
);

// ---------------------------------------------------------------------------
// 4. HOLD band + hard blocks
// ---------------------------------------------------------------------------
console.log("== 4. agent: school-fees / education / 4200 (HOLD band) ==");
expect(
  "p-2 hold",
  await agentCheck("p-2 school-fees education 4200", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2",
  }),
  "HOLD",
  ["guardian_approval_required"],
);

console.log("== 5. agent: hard-policy blocks ==");
expect(
  "p-3 above hold limit",
  await agentCheck("p-3 tesco groceries 12000", {
    amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-3",
  }),
  "BLOCK",
  ["amount_above_hold_limit"],
);
expect(
  "p-4 blocked merchant",
  await agentCheck("p-4 bet365 groceries 900", {
    amount_cents: 900, currency: "GBP", merchant: "bet365", category: "groceries", payment_id: "p-4",
  }),
  "BLOCK",
  ["merchant_blocked"],
);
expect(
  "p-5 category not allowed",
  await agentCheck("p-5 tesco gambling 900", {
    amount_cents: 900, currency: "GBP", merchant: "tesco", category: "gambling", payment_id: "p-5",
  }),
  "BLOCK",
  ["category_not_allowed"],
);

// ---------------------------------------------------------------------------
// 6. Guarded HOLD: the agent cannot approve its own hold
// ---------------------------------------------------------------------------
console.log("== 6. agent tries to self-approve p-2 (expect HOLD, approval_requires_owner) ==");
expect(
  "p-2 self-approve",
  await agentCheck("p-2 agent guardian_approved=true", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2", guardian_approved: true,
  }),
  "HOLD",
  ["guardian_approval_required", "approval_requires_owner"],
);

console.log("== 7. owner approves p-2 (self-call, guardian_approved=true) ==");
const approveP2 = await ownerTry("owner approve p-2", "check-payment", {
  amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2", guardian_approved: true,
});
record("owner approve p-2", approveP2);
expect("owner approve p-2", approveP2, "ALLOW", ["guardian_approved"]);

console.log("== 8. agent replays p-2 ==");
expect(
  "p-2 replay",
  await agentCheck("p-2 replay", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2",
  }),
  "BLOCK",
  ["duplicate_payment"],
);

// ---------------------------------------------------------------------------
// 9. Charge up to the daily limit (5/day)
// ---------------------------------------------------------------------------
console.log("== 9. charge until the daily limit (5/day) is reached ==");
expect(
  "p-7 auto",
  await agentCheck("p-7 tesco groceries 1250", {
    amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-7",
  }),
  "ALLOW",
  ["auto_approve"],
);
for (const pid of ["p-8", "p-9"]) {
  expect(
    `${pid} hold`,
    await agentCheck(`${pid} school-fees education 4200`, {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: pid,
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  const approved = await ownerTry(`owner approve ${pid}`, "check-payment", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: pid, guardian_approved: true,
  });
  record(`owner approve ${pid}`, approved);
  expect(`owner approve ${pid}`, approved, "ALLOW", ["guardian_approved"]);
}
expect(
  "p-10 daily limit",
  await agentCheck("p-10 tesco groceries 900 (6th charge today)", {
    amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-10",
  }),
  "BLOCK",
  ["daily_limit_reached"],
);

// ---------------------------------------------------------------------------
// 10. Policy update lifts the daily cap; monthly budget still binds
// ---------------------------------------------------------------------------
console.log("== 10. set-policy with daily_limit raised to 50 ==");
const policy2 = { ...policy, daily_limit: 50 };
const setp2 = await ownerTry("set-policy #2", "set-policy", policy2);
console.log("set-policy:", JSON.stringify(setp2));

expect(
  "p-11 hold",
  await agentCheck("p-11 school-fees education 5000", {
    amount_cents: 5000, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-11",
  }),
  "HOLD",
  ["guardian_approval_required"],
);
const approveP11 = await ownerTry("owner approve p-11", "check-payment", {
  amount_cents: 5000, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-11", guardian_approved: true,
});
record("owner approve p-11", approveP11);
expect("owner approve p-11", approveP11, "ALLOW", ["guardian_approved"]);

expect(
  "p-12 monthly limit",
  await agentCheck("p-12 school-fees education 5000 (would exceed 25000/month)", {
    amount_cents: 5000, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-12",
  }),
  "BLOCK",
  ["monthly_limit_exceeded"],
);

// ---------------------------------------------------------------------------
// 11. Input validation: a bad payment is refused and the error names the field
// ---------------------------------------------------------------------------
console.log("== 11. agent sends an invalid payment (amount 0) ==");
try {
  await agentRaw({ amount_cents: 0, currency: "GBP", merchant: "tesco", category: "groceries" });
  failures.push("invalid payment: expected an error but the call succeeded");
  console.log("invalid payment: UNEXPECTED SUCCESS");
} catch (e: any) {
  const msg = String(e?.message ?? e);
  console.log(`invalid payment refused: status=${e?.status} reason=${e?.reason ?? ""} message=${msg.slice(0, 140)}`);
}

// ---------------------------------------------------------------------------
// 12. Grant boundary: the agent cannot set policy or forget
// ---------------------------------------------------------------------------
console.log("== 12. agent tries owner-only functions (expect refusal) ==");
await expectAgentRefused("agent set-policy", "set-policy", policy);
await expectAgentRefused("agent forget", "forget", {});

// ---------------------------------------------------------------------------
// 13. Owner status + offline chain verification
// ---------------------------------------------------------------------------
console.log("== 13. status before forget ==");
const st2 = await ownerTry("status pre-forget", "status", {});
console.log("status:", JSON.stringify(st2));
if (!st2 || st2.spent_cents !== 20100 || st2.txn_count !== 6 || st2.monthly_remaining_cents !== 4900 || st2.chain?.seq !== 17) {
  failures.push(`status pre-forget: expected spent=20100 txn=6 remaining=4900 chain.seq=17, got ${JSON.stringify(st2)}`);
}

const chain = verifyChain(receipts);
console.log(`== 14. receipt chain (${receipts.length} receipts): ${chain.ok ? "VERIFIED" : "FAILED"} — ${chain.detail}`);
if (!chain.ok) failures.push(`receipt chain: ${chain.detail}`);

console.log("== 15. activity log (custom vault_op=check-payment) ==");
try {
  const page: any = await t3n.getActivityLog({ limit: 50, custom: { vault_op: "check-payment" } });
  const entries = page.entries ?? [];
  console.log("check-payment log entries on this tenant:", entries.length);
  for (const en of entries.slice(0, 5)) {
    console.log(
      ` log: seq=${en.seq_no} caller=${en.caller_type} actor…${String(en.actor).slice(-8)} fn=${en.function} outcome=${en.outcome} custom=${JSON.stringify(en.custom ?? {})}`,
    );
  }
} catch (e: any) {
  console.log("activity log err:", String(e?.message ?? e).slice(0, 200));
}

// ---------------------------------------------------------------------------
// 16. Right to erasure: forget, then prove the vault is empty
// ---------------------------------------------------------------------------
console.log("== 16. forget as owner ==");
const forgotten = await ownerTry("forget", "forget", {});
console.log("forget:", JSON.stringify(forgotten));
if (!forgotten || forgotten.complete !== true || !(forgotten.deleted >= 5)) {
  failures.push(`forget: expected complete=true and deleted>=5, got ${JSON.stringify(forgotten)}`);
}

console.log("== 17. status after forget ==");
const st3 = await ownerTry("status after forget", "status", {});
console.log("status:", JSON.stringify(st3));
if (!st3 || st3.has_policy !== false || st3.spent_cents !== 0 || st3.chain?.seq !== 0) {
  failures.push(`status after forget: expected has_policy=false spent=0 chain.seq=0, got ${JSON.stringify(st3)}`);
}

console.log("== 18. agent check after forget ==");
expect(
  "p-99 after forget",
  await agentCheck("p-99 tesco groceries 500 (no policy)", {
    amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-99",
  }),
  "BLOCK",
  ["no_policy"],
);

// ---------------------------------------------------------------------------
// 17. Re-provision the vault for the app step
// ---------------------------------------------------------------------------
console.log("== 19. re-provision for the app step ==");
const setp3 = await ownerTry("set-policy #3", "set-policy", policy);
console.log("set-policy:", JSON.stringify(setp3));
const st4 = await ownerTry("status final", "status", {});
console.log("status:", JSON.stringify(st4));
if (!st4 || st4.has_policy !== true || st4.spent_cents !== 0 || st4.chain?.seq !== 0) {
  failures.push(`status final: expected has_policy=true spent=0 chain.seq=0, got ${JSON.stringify(st4)}`);
}

console.log("== 20. tenant balance ==");
try {
  const bal = await t3n.getBalance();
  console.log("tenant balance available:", formatTokens(bal.available));
} catch (e: any) {
  console.log("balance err:", String(e?.message ?? e).slice(0, 200));
}

console.log(failures.length === 0 ? "EXPECTATIONS: ALL OK" : `EXPECTATIONS FAILED:\n - ${failures.join("\n - ")}`);
if (failures.length > 0) process.exit(1);
