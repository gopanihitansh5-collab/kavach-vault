/**
 * LIVE app smoke — KavachVaultApp → createLiveInvokers → T3N testnet contract `pausevault` 0.1.1.
 *
 *   set -a; . ~/.hermes/secrets/master.env; set +a
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx app/src/live_smoke.ts
 *
 * One real household sequence through the app layer (no mock): owner set-policy → agent ALLOW →
 * agent HOLD (guardian alert) → agent self-approval attempt (refused) → agent BLOCK → owner
 * approveHold → agent replay BLOCK → status → chain verify → forget → re-provision.
 *
 * Writes:
 *   proof/step8_live_smoke.log        — transcript (real T3N responses, no secrets)
 *   proof/step8_live_smoke_state.json — app state (alerts + receipts) before forget
 *
 * Spends testnet credits (owner self-calls + delegated agent checks). No secrets are printed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConsoleNotifier } from "./notifiers.ts";
import { KavachVaultApp } from "./vaultClient.ts";
import { createLiveInvokers } from "./invokers.ts";
import type { CheckOutcome, PaymentRequest, Policy } from "./types.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const RUNTIME_ENV = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const policy = JSON.parse(fs.readFileSync(path.join(repoRoot, "contract/examples/policy.json"), "utf8")) as Policy;

const rt: Record<string, string> = {};
for (const l of fs.readFileSync(RUNTIME_ENV, "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) rt[m[1]] = m[2];
}
const contractId = rt.T3N_CONTRACT_PAUSEVAULT;
const contractVersion = rt.T3N_CONTRACT_PAUSEVAULT_VERSION;
const tenantDid = rt.T3N_TENANT_DID;
const agentApiKey = rt.T3N_AGENT_API_KEY;

const lines: string[] = [];
function out(s = ""): void {
  lines.push(s);
  console.log(s);
}

const failures: string[] = [];

function expectCheck(label: string, res: CheckOutcome | undefined, verdict: string, reasons?: string[]): void {
  if (!res) {
    failures.push(`${label}: no response`);
    return;
  }
  if (res.verdict !== verdict) failures.push(`${label}: expected ${verdict}, got ${res.verdict} (${JSON.stringify(res.reasons)})`);
  if (reasons && JSON.stringify(res.reasons) !== JSON.stringify(reasons)) {
    failures.push(`${label}: expected reasons ${JSON.stringify(reasons)}, got ${JSON.stringify(res.reasons)}`);
  }
  if (!res.chain.ok) failures.push(`${label}: chain verification failed (${res.chain.detail})`);
}

const proof = {
  log: path.join(repoRoot, "proof/step8_live_smoke.log"),
  state: path.join(repoRoot, "proof/step8_live_smoke_state.json"),
};

out("== Pause / Kavach Family Vault — LIVE app smoke (KavachVaultApp → T3N testnet, contract 0.1.1) ==");
out(`time: ${new Date().toISOString()}  contract: ${contractId} v${contractVersion}  tenant: ${tenantDid.slice(0, 22)}…`);
out(`policy: ${policy.currency} auto=${policy.auto_approve_cents} hold=${policy.hold_limit_cents} monthly=${policy.monthly_limit_cents} daily=${policy.daily_limit}`);
out("");

if (!contractId || !contractVersion || !tenantDid || !agentApiKey) {
  console.error("missing runtime env values (T3N_CONTRACT_PAUSEVAULT, …_VERSION, T3N_TENANT_DID, T3N_AGENT_API_KEY)");
  process.exit(1);
}

const { owner, agent } = await createLiveInvokers({ contractId, contractVersion, tenantDid, agentApiKey });
const notifier = new ConsoleNotifier((l) => out(l));
const app = new KavachVaultApp({ owner, agent, notifier, mode: "live" });

function showCheck(res: CheckOutcome): void {
  if (res.receipt) {
    out(
      `   receipt seq=${res.receipt.seq} prev=${res.receipt.prev_head.slice(0, 12)}… head=${res.receipt.head.slice(0, 12)}… chain=${res.chain.ok ? "ok" : "FAILED"} (${res.chain.count})`,
    );
  } else {
    out("   no receipt (vault has no policy)");
  }
  if (res.alert) out(`   alert ${res.alert.payment_id}: status=${res.alert.status} notified=${res.alert.notifications}x self_approve=${res.alert.self_approval_attempts}`);
}

async function agentCheck(label: string, payment: PaymentRequest): Promise<CheckOutcome> {
  const res = await app.checkPayment(payment);
  out(`AGENT  ${label}: verdict=${res.verdict} reasons=${JSON.stringify(res.reasons)} payment_id=${res.payment_id}`);
  showCheck(res);
  return res;
}

try {
  out("== 1. status before (owner) ==");
  const st0 = await app.status();
  out(`status: has_policy=${st0.has_policy} spent_cents=${st0.spent_cents} chain.seq=${st0.chain.seq}`);

  out("");
  out("== 2. seal the family policy (owner set-policy) ==");
  const setp = await app.setPolicy(policy);
  out(`set-policy: ${JSON.stringify(setp)}`);
  if (setp.policy_set !== true) failures.push("set-policy did not return policy_set=true");

  out("");
  out("== 3. auto-approve band (agent) ==");
  expectCheck(
    "smoke-1",
    await agentCheck("smoke-1 tesco groceries 1250", {
      amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "smoke-1",
    }),
    "ALLOW",
    ["auto_approve"],
  );

  out("");
  out("== 4. hold band: £42 school fees → guardian alert (agent) ==");
  expectCheck(
    "smoke-2 hold",
    await agentCheck("smoke-2 school-fees education 4200", {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "smoke-2",
    }),
    "HOLD",
    ["guardian_approval_required"],
  );

  out("");
  out("== 5. agent tries to self-approve smoke-2 (expect HOLD, approval_requires_owner) ==");
  expectCheck(
    "smoke-2 self-approve",
    await agentCheck("smoke-2 agent guardian_approved=true", {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "smoke-2", guardian_approved: true,
    }),
    "HOLD",
    ["guardian_approval_required", "approval_requires_owner"],
  );

  out("");
  out("== 6. hard block above hold limit (agent) ==");
  expectCheck(
    "smoke-3 above hold limit",
    await agentCheck("smoke-3 tesco groceries 12000", {
      amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "smoke-3",
    }),
    "BLOCK",
    ["amount_above_hold_limit"],
  );

  out("");
  out("== 7. guardian approves smoke-2 (owner approveHold) ==");
  const approved = await app.approveHold("smoke-2");
  out(`OWNER  approve smoke-2: verdict=${approved.verdict} reasons=${JSON.stringify(approved.reasons)} payment_id=${approved.payment_id}`);
  showCheck(approved);
  expectCheck("owner approve smoke-2", approved, "ALLOW", ["guardian_approved"]);
  if (approved.alert.status !== "approved") failures.push(`alert status after approve: expected approved, got ${approved.alert.status}`);

  out("");
  out("== 8. agent replays smoke-2 (expect BLOCK duplicate_payment) ==");
  expectCheck(
    "smoke-2 replay",
    await agentCheck("smoke-2 replay", {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "smoke-2",
    }),
    "BLOCK",
    ["duplicate_payment"],
  );

  out("");
  out("== 9. status (owner) ==");
  const st1 = await app.status();
  out(`status: ${JSON.stringify(st1)}`);
  if (!st1.has_policy) failures.push("status: expected has_policy=true");
  if (st1.spent_cents !== 5450) failures.push(`status: expected spent_cents=5450, got ${st1.spent_cents}`);
  if (st1.txn_count !== 2) failures.push(`status: expected txn_count=2, got ${st1.txn_count}`);
  if (st1.chain.seq !== 6) failures.push(`status: expected chain.seq=6, got ${st1.chain.seq}`);

  out("");
  out("== 10. app receipt book + chain verification ==");
  const chain = app.verify();
  out(`receipts=${app.listReceipts().length} chain=${chain.ok ? "VERIFIED" : "FAILED"} — ${chain.detail} head=${chain.head}`);
  if (!chain.ok) failures.push(`chain: ${chain.detail}`);
  if (chain.count !== 6) failures.push(`chain: expected 6 receipts, got ${chain.count}`);
  out(`alerts: ${app.listAlerts().map((a) => `${a.payment_id}:${a.status}`).join(", ")}`);

  fs.writeFileSync(
    proof.state,
    `${JSON.stringify(
      {
        at: new Date().toISOString(),
        contract: contractId,
        version: contractVersion,
        mode: app.mode,
        receipts: app.listReceipts(),
        alerts: app.listAlerts(),
        status: st1,
        verify: chain,
      },
      null,
      2,
    )}\n`,
  );

  out("");
  out("== 11. forget (owner) ==");
  const forgotten = await app.forget();
  out(`forget: ${JSON.stringify(forgotten)}`);
  if (!forgotten.complete) failures.push("forget: expected complete=true");
  if (app.listReceipts().length !== 0) failures.push("forget: local receipt book not cleared");

  out("");
  out("== 12. status after forget (owner) ==");
  const st2 = await app.status();
  out(`status: ${JSON.stringify(st2)}`);
  if (st2.has_policy !== false || st2.spent_cents !== 0 || st2.chain.seq !== 0) {
    failures.push(`status after forget: expected empty vault, got ${JSON.stringify(st2)}`);
  }

  out("");
  out("== 13. re-provision for the next run (owner set-policy) ==");
  const setp2 = await app.setPolicy(policy);
  out(`set-policy: ${JSON.stringify(setp2)}`);
  const st3 = await app.status();
  out(`status: has_policy=${st3.has_policy} spent_cents=${st3.spent_cents} monthly_remaining_cents=${st3.monthly_remaining_cents} chain.seq=${st3.chain.seq}`);
  if (!st3.has_policy || st3.spent_cents !== 0 || st3.chain.seq !== 0) {
    failures.push(`status final: expected re-provisioned empty vault, got ${JSON.stringify(st3)}`);
  }
} catch (err) {
  const e = err as { message?: string; code?: string };
  failures.push(`unexpected error: ${e?.code ?? ""} ${String(e?.message ?? err).slice(0, 300)}`);
  out(`UNEXPECTED ERROR: ${String(e?.message ?? err).slice(0, 300)}`);
}

out("");
out(failures.length === 0 ? "LIVE SMOKE: ALL OK" : `LIVE SMOKE FAILED:\n - ${failures.join("\n - ")}`);

fs.writeFileSync(proof.log, `${lines.join("\n")}\n`);
console.log(`record: proof/step8_live_smoke.log · proof/step8_live_smoke_state.json`);
if (failures.length > 0) process.exit(1);
