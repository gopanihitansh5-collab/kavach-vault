/**
 * Offline end-to-end demo of the Kavach Voice → KavachVault app workflow.
 *
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx app/src/demo.ts
 *
 * Runs the 17-receipt household scenario against the TypeScript mock of the TEE
 * contract (same flow as the live T3N proof), then the erasure proofs, and writes:
 *   proof/step8_app_demo.log             — transcript
 *   proof/step8_dashboard.html           — guardian dashboard snapshot (p-2 pending)
 *   proof/step8_dashboard_hold_state.json — dashboard model while a hold is pending
 *   proof/step8_app_state.json           — full state after 17 receipts (before forget)
 * No network, no credits, no secrets.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ManualClock } from "./clock.ts";
import { buildDashboardModel, renderDashboardHtml } from "./dashboard.ts";
import { MockVaultWorld } from "./mockVault.ts";
import { ConsoleNotifier } from "./notifiers.ts";
import { KavachVaultApp } from "./vaultClient.ts";
import type { CheckOutcome, PaymentRequest, Policy } from "./types.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const policy = JSON.parse(fs.readFileSync(path.join(repoRoot, "contract/examples/policy.json"), "utf8")) as Policy;

const lines: string[] = [];
function out(s = ""): void {
  lines.push(s);
  console.log(s);
}

const failures: string[] = [];
const START = Math.floor(Date.parse("2026-12-17T12:00:00Z") / 1000);
const clock = new ManualClock(START);
const world = new MockVaultWorld({ clock: clock.now });
const notifier = new ConsoleNotifier((l) => out(l));
const app = new KavachVaultApp({
  owner: world.owner(),
  agent: world.agent(),
  notifier,
  clock: clock.now,
  mode: "mock",
});

function showReceipt(res: CheckOutcome): void {
  if (res.receipt) {
    out(
      `   receipt seq=${res.receipt.seq} prev=${res.receipt.prev_head.slice(0, 12)}… head=${res.receipt.head.slice(0, 12)}… chain=${res.chain.ok ? "ok" : "FAILED"} (${res.chain.count})`,
    );
  } else {
    out(`   no receipt (vault has no policy)`);
  }
  if (res.alert) out(`   alert ${res.alert.payment_id}: status=${res.alert.status} notified=${res.alert.notifications}x`);
}

function expectRule(label: string, res: CheckOutcome | undefined, verdict: string, reasons?: string[]): void {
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

async function agentCheck(label: string, payment: PaymentRequest): Promise<CheckOutcome> {
  clock.advance(4);
  const res = await app.checkPayment(payment);
  out(`AGENT  ${label}: verdict=${res.verdict} reasons=${JSON.stringify(res.reasons)} payment_id=${res.payment_id}`);
  showReceipt(res);
  return res;
}

async function ownerApprove(label: string, paymentId: string): Promise<CheckOutcome> {
  clock.advance(4);
  const res = await app.approveHold(paymentId);
  out(`OWNER  ${label}: verdict=${res.verdict} reasons=${JSON.stringify(res.reasons)} payment_id=${res.payment_id}`);
  showReceipt(res);
  return res;
}

const proof = {
  demo: path.join(repoRoot, "proof/step8_app_demo.log"),
  html: path.join(repoRoot, "proof/step8_dashboard.html"),
  holdState: path.join(repoRoot, "proof/step8_dashboard_hold_state.json"),
  state: path.join(repoRoot, "proof/step8_app_state.json"),
};

// ---------------------------------------------------------------------------
out("== Pause / Kavach Family Vault — offline app demo (mock of contract pausevault 0.1.1) ==");
out(`clock start: ${new Date(START * 1000).toISOString()}  policy: ${policy.currency} auto=${policy.auto_approve_cents} hold=${policy.hold_limit_cents} monthly=${policy.monthly_limit_cents} daily=${policy.daily_limit}`);
out("");
out("== 1. seal the family policy (owner) ==");
const setp = await app.setPolicy(policy);
out(`set-policy: ${JSON.stringify(setp)}`);
if (setp.policy_set !== true) failures.push("set-policy did not return policy_set=true");

out("");
out("== 2. auto-approve band (agent) ==");
expectRule(
  "p-1",
  await agentCheck("p-1 tesco groceries 1250", { amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1" }),
  "ALLOW",
  ["auto_approve"],
);

out("");
out("== 3. hold band: £42 school fees → guardian alert (agent) ==");
expectRule(
  "p-2 hold",
  await agentCheck("p-2 school-fees education 4200", {
    amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2",
  }),
  "HOLD",
  ["guardian_approval_required"],
);

// Snapshot the guardian dashboard while p-2 is pending.
const holdModel = await buildDashboardModel(app, clock.now);
fs.writeFileSync(proof.holdState, JSON.stringify(holdModel, null, 2) + "\n");
fs.writeFileSync(proof.html, renderDashboardHtml(holdModel));
out(
  `   dashboard snapshot: pending=${holdModel.alerts.pending.length} alert=${holdModel.alerts.pending[0]?.payment_id} receipts=${holdModel.totals.checks} (proof/step8_dashboard.html)`,
);
if (holdModel.alerts.pending.length !== 1 || holdModel.alerts.pending[0]?.payment_id !== "p-2") {
  failures.push("dashboard snapshot: expected exactly one pending alert for p-2");
}
if (!holdModel.alerts.pending[0]?.notified) failures.push("p-2 alert was not notified to the guardian");

out("");
out("== 4. hard blocks (agent) ==");
expectRule(
  "p-3 above hold limit",
  await agentCheck("p-3 tesco groceries 12000", { amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-3" }),
  "BLOCK",
  ["amount_above_hold_limit"],
);
expectRule(
  "p-4 blocked merchant",
  await agentCheck("p-4 bet365 groceries 900", { amount_cents: 900, currency: "GBP", merchant: "bet365", category: "groceries", payment_id: "p-4" }),
  "BLOCK",
  ["merchant_blocked"],
);
expectRule(
  "p-5 category not allowed",
  await agentCheck("p-5 tesco gambling 900", { amount_cents: 900, currency: "GBP", merchant: "tesco", category: "gambling", payment_id: "p-5" }),
  "BLOCK",
  ["category_not_allowed"],
);

out("");
out("== 5. the agent cannot approve its own hold ==");
const selfApprove = await agentCheck("p-2 agent guardian_approved=true", {
  amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2", guardian_approved: true,
});
expectRule("p-2 self-approve", selfApprove, "HOLD", ["guardian_approval_required", "approval_requires_owner"]);
if (selfApprove.alert?.self_approval_attempts !== 1) failures.push("self-approval attempt was not recorded on the alert");

out("");
out("== 6. the guardian approves p-2 in the app (owner self-call) ==");
expectRule("owner approve p-2", await ownerApprove("approve p-2", "p-2"), "ALLOW", ["guardian_approved"]);

out("");
out("== 7. replay of an executed payment is blocked ==");
expectRule(
  "p-2 replay",
  await agentCheck("p-2 replay", { amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2" }),
  "BLOCK",
  ["duplicate_payment"],
);

out("");
out("== 8. charge up to the daily limit (5/day) ==");
expectRule(
  "p-7 auto",
  await agentCheck("p-7 tesco groceries 1250", { amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-7" }),
  "ALLOW",
  ["auto_approve"],
);
for (const pid of ["p-8", "p-9"]) {
  expectRule(
    `${pid} hold`,
    await agentCheck(`${pid} school-fees education 4200`, {
      amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: pid,
    }),
    "HOLD",
    ["guardian_approval_required"],
  );
  expectRule(`owner approve ${pid}`, await ownerApprove(`approve ${pid}`, pid), "ALLOW", ["guardian_approved"]);
}
expectRule(
  "p-10 daily limit",
  await agentCheck("p-10 tesco groceries 900 (6th charge today)", {
    amount_cents: 900, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-10",
  }),
  "BLOCK",
  ["daily_limit_reached"],
);

out("");
out("== 9. guardian raises the daily cap; monthly budget still binds ==");
clock.advance(4);
const setp2 = await app.setPolicy({ ...policy, daily_limit: 50 });
out(`set-policy (daily_limit=50): ${JSON.stringify(setp2)}`);
expectRule(
  "p-11 hold",
  await agentCheck("p-11 school-fees education 5000", {
    amount_cents: 5000, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-11",
  }),
  "HOLD",
  ["guardian_approval_required"],
);
expectRule("owner approve p-11", await ownerApprove("approve p-11", "p-11"), "ALLOW", ["guardian_approved"]);
expectRule(
  "p-12 monthly limit",
  await agentCheck("p-12 school-fees education 5000 (would exceed 25000/month)", {
    amount_cents: 5000, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-12",
  }),
  "BLOCK",
  ["monthly_limit_exceeded"],
);

out("");
out("== 10. app status + dashboard after 17 receipts ==");
const st = await app.status();
out(`status: spent=${st.spent_cents} txn_count=${st.txn_count} day=${st.day} day_txn_count=${st.day_txn_count} remaining=${st.monthly_remaining_cents} chain.seq=${st.chain.seq} head=${st.chain.head}`);
if (st.spent_cents !== 20100 || st.txn_count !== 6 || st.monthly_remaining_cents !== 4900 || st.chain.seq !== 17) {
  failures.push(`status: expected spent=20100 txn=6 remaining=4900 seq=17, got ${JSON.stringify(st)}`);
}
const finalModel = await buildDashboardModel(app, clock.now);
out(
  `dashboard: receipts=${finalModel.totals.checks} ALLOW=${finalModel.totals.allow} HOLD=${finalModel.totals.hold} BLOCK=${finalModel.totals.block} pending=${finalModel.alerts.pending.length} resolved=${finalModel.alerts.resolved.length} chain=${finalModel.chain.ok ? "VERIFIED" : "FAILED"} (${finalModel.chain.detail})`,
);
if (finalModel.totals.checks !== 17) failures.push(`dashboard: expected 17 receipts, got ${finalModel.totals.checks}`);
if (!finalModel.chain.ok) failures.push(`dashboard: chain verification failed: ${finalModel.chain.detail}`);
if (finalModel.alert_counts.approved !== 4) failures.push(`dashboard: expected 4 approved alerts (p-2, p-8, p-9, p-11), got ${finalModel.alert_counts.approved}`);

fs.writeFileSync(
  proof.state,
  JSON.stringify(
    {
      captured_at: new Date(clock.now() * 1000).toISOString(),
      mode: app.mode,
      contract: "z:6ec29eeb…32ed:pausevault 0.1.1 (contract_id 1315) — offline mock of the same logic",
      dashboard: finalModel,
      app_state: app.exportState(),
    },
    null,
    2,
  ) + "\n",
);
out(`wrote ${path.relative(repoRoot, proof.state)} (${finalModel.totals.checks} receipts, head ${finalModel.chain.head.slice(0, 16)}…)`);

out("");
out("== 11. forget: right to erasure ==");
const forgotten = await app.forget();
out(`forget: ${JSON.stringify(forgotten)}`);
if (forgotten.complete !== true || forgotten.deleted !== 9) {
  failures.push(`forget: expected complete=true deleted=9 (policy+chain+ledger+6 markers), got ${JSON.stringify(forgotten)}`);
}
const stAfter = await app.status();
out(`status after forget: has_policy=${stAfter.has_policy} spent=${stAfter.spent_cents} chain.seq=${stAfter.chain.seq} local receipts=${app.listReceipts().length}`);
if (stAfter.has_policy !== false || stAfter.spent_cents !== 0 || stAfter.chain.seq !== 0) {
  failures.push(`status after forget: expected an empty vault, got ${JSON.stringify(stAfter)}`);
}
if (app.listReceipts().length !== 0) failures.push("forget: local receipt book was not cleared");

out("");
out("== 12. agent check after forget → no_policy ==");
expectRule(
  "p-99 after forget",
  await agentCheck("p-99 tesco groceries 500 (no policy)", {
    amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-99",
  }),
  "BLOCK",
  ["no_policy"],
);

out("");
out("== 13. re-seal the policy for the next session ==");
const setp3 = await app.setPolicy(policy);
const stFinal = await app.status();
out(`set-policy: ${JSON.stringify(setp3)}  status: has_policy=${stFinal.has_policy} spent=${stFinal.spent_cents} chain.seq=${stFinal.chain.seq}`);
if (!stFinal.has_policy || stFinal.spent_cents !== 0 || stFinal.chain.seq !== 0) {
  failures.push(`final status: expected has_policy=true spent=0 seq=0, got ${JSON.stringify(stFinal)}`);
}

out("");
out(failures.length === 0 ? "DEMO: ALL OK" : `DEMO FAILED:\n - ${failures.join("\n - ")}`);
fs.writeFileSync(proof.demo, lines.join("\n") + "\n");
if (failures.length > 0) process.exit(1);
